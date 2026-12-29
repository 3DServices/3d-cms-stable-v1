/**
 * AIWorkloadsPage — Waswa AI Console (/ai)
 *
 * Where administrators and product managers train and correct Waswa.
 *
 *   KPIs:           waiting for review · flagged answers · awaiting approval ·
 *                   live corrections · answers in the last 30 days
 *   Queue:          everything waiting on a person (flags, approvals, rechecks,
 *                   documents), oldest first
 *   Corrections:    every staff-written answer by status, plus a "test a
 *                   question" box showing which live correction would match
 *   Conversations:  what people asked and what Waswa answered, with evidence
 *   Documents:      upload, new versions, approve, remove/restore, who may see
 *                   each one (DocumentsTab)
 *
 * Permissions come from the server (GET /assistant/console/summary → you):
 * waswa.review to see and write, waswa.approve to sign off. The server
 * enforces them regardless of what this screen shows.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  archiveWaswaConversation,
  confirmWaswaAnswer,
  decideWaswaAnswer,
  deleteWaswaAnswer,
  getWaswaConversations,
  getWaswaQueue,
  getWaswaSummary,
  listWaswaAnswers,
  previewWaswaMatch,
  resolveWaswaFeedback,
  restoreWaswaConversation,
  retireWaswaAnswer,
  reviewWaswaSource,
  submitWaswaAnswer,
} from "../../api/services/waswa.service";
import { getAccountUid } from "../../api/services/auth.service";
import type {
  WaswaAnswer,
  WaswaConversationRow,
  WaswaQueueItem,
  WaswaSummary,
} from "../../api/types";
import { AnswerEditor, type AnswerPrefill } from "./AnswerEditor";
import { ConversationView } from "./ConversationView";
import { DocumentsTab } from "./DocumentsTab";
import { Btn, ConfirmAction, Empty, Notice, Pill } from "./parts";
import { day, errText, inputCls, kindLabel, ownerLabel, statusTone, when } from "./format";

type Tab = "queue" | "answers" | "conversations" | "documents";

const TABS: { id: Tab; label: string }[] = [
  { id: "queue",         label: "Review queue"  },
  { id: "answers",       label: "Corrections"   },
  { id: "conversations", label: "Conversations" },
  { id: "documents",     label: "Documents"     },
];

const ANSWER_FILTERS = [
  { id: "approved", label: "Live"     },
  { id: "pending",  label: "Awaiting approval" },
  { id: "draft",    label: "Drafts"   },
  { id: "rejected", label: "Rejected" },
  { id: "retired",  label: "Retired"  },
  { id: "",         label: "All"      },
];

const API_BASE = import.meta.env.VITE_API_BASE_URL as string | undefined;

/** The API has no such route (HTTP 404/405): the server is not running the
 * console backend. Any other failure, JSON or not, is a real error to show. */
function isMissingEndpoint(e: { status?: number } | null | undefined): boolean {
  return !!e && (e.status === 404 || e.status === 405);
}

function Stat({ label, value, sub, tone = "#111B21" }: { label: string; value: React.ReactNode; sub?: string; tone?: string }) {
  return (
    <div className="border border-[#E9EDEF] rounded-xl bg-white px-3 py-2.5 min-w-0">
      <div className="text-[11px] text-[#667781] truncate">{label}</div>
      <div className="text-[20px] font-black mt-0.5 tabular-nums" style={{ color: tone }}>{value}</div>
      {sub && <div className="text-[10px] text-[#667781] mt-0.5 truncate">{sub}</div>}
    </div>
  );
}

export function AIWorkloadsPage() {
  const [params, setParams] = useSearchParams();
  const tab = (TABS.some((t) => t.id === params.get("tab")) ? params.get("tab") : "queue") as Tab;
  const [tabError, setTabError] = useState<string | null>(null);
  const [tabInfo, setTabInfo] = useState<string | null>(null);
  const setTab = (t: Tab) => {
    // A message about the last action belongs to the tab it happened on.
    setTabInfo(null);
    setTabError(null);
    setParams((p) => { p.set("tab", t); return p; }, { replace: true });
  };

  const myAccountUid = useMemo(() => getAccountUid(), []);

  // ── Summary / permissions ────────────────────────────────────────────────
  const [summary, setSummary] = useState<WaswaSummary | null>(null);
  const [denied, setDenied] = useState(false);
  const [pageError, setPageError] = useState<string | null>(null);
  // The API answered, but not with the console endpoints (usually HTTP 404 from
  // a server that is not running the waswa-ai backend). One clear banner
  // instead of a parse error per request.
  const [apiMissing, setApiMissing] = useState<number | null>(null);
  const perms = summary?.you.permissions ?? [];
  const canApprove = perms.includes("waswa.approve");
  // Administrators may approve their own corrections and the documents they
  // uploaded; everyone else still needs a second person. The server decides — this only mirrors
  // it so the console doesn't offer a button that would be refused.
  const canSelfApprove = canApprove && summary?.you.can_self_approve === true;
  // can_self_approve is the server's is_admin: admins may edit others' drafts.
  const isAdmin = summary?.you.can_self_approve === true;

  const loadSummary = useCallback(() => {
    getWaswaSummary()
      .then((res) => { setSummary(res.data); setDenied(false); setPageError(null); setApiMissing(null); })
      .catch((e: { status?: number; message?: string }) => {
        if (e?.status === 403) { setDenied(true); return; }
        if (isMissingEndpoint(e)) { setApiMissing(e.status ?? 0); setPageError(null); return; }
        setPageError(errText(e));
      });
  }, []);

  // ── Data per tab ─────────────────────────────────────────────────────────
  const [queue, setQueue] = useState<WaswaQueueItem[]>([]);
  const [answers, setAnswers] = useState<WaswaAnswer[]>([]);
  const [answerFilter, setAnswerFilter] = useState("approved");
  const [answerSearch, setAnswerSearch] = useState("");
  // What is actually searched: the box, once typing pauses.
  const [answerQuery, setAnswerQuery] = useState("");
  useEffect(() => {
    const t = window.setTimeout(() => setAnswerQuery(answerSearch.trim()), 300);
    return () => window.clearTimeout(t);
  }, [answerSearch]);
  const [convs, setConvs] = useState<WaswaConversationRow[]>([]);
  const [convSurface, setConvSurface] = useState("");
  const [convFlagged, setConvFlagged] = useState(false);
  const [convArchived, setConvArchived] = useState(false);
  const [loading, setLoading] = useState(true);
  // The tab request in flight. A newer one cancels it, so a slow reply for an
  // old filter or search can never overwrite the current one.
  const tabRequest = useRef<AbortController | null>(null);
  useEffect(() => () => tabRequest.current?.abort(), []);

  // State is only set in the promise callbacks, never synchronously, so the
  // effect that calls this does not cascade renders.
  const loadTab = useCallback(() => {
    tabRequest.current?.abort();
    const ctl = new AbortController();
    tabRequest.current = ctl;
    const opts = { signal: ctl.signal };
    const ok = () => { if (ctl.signal.aborted) return; setTabError(null); setLoading(false); };
    const fail = (e: unknown) => {
      if (ctl.signal.aborted) return;      // superseded: not an error
      // The page banner already explains a missing backend; don't repeat it per tab.
      setTabError(isMissingEndpoint(e as { status?: number }) ? null : errText(e));
      setLoading(false);
    };
    if (tab === "queue") {
      getWaswaQueue(undefined, 100, 0, opts)
        .then((r) => { if (ctl.signal.aborted) return; setQueue(r.data.items); ok(); }).catch(fail);
    } else if (tab === "answers") {
      listWaswaAnswers({ status: answerFilter || undefined, q: answerQuery || undefined, limit: 100 }, opts)
        .then((r) => { if (ctl.signal.aborted) return; setAnswers(r.data.answers); ok(); }).catch(fail);
    } else if (tab === "conversations") {
      getWaswaConversations({ surface: convSurface || undefined, flagged: convFlagged, archived: convArchived, limit: 50 }, opts)
        .then((r) => { if (ctl.signal.aborted) return; setConvs(r.data.conversations); ok(); }).catch(fail);
    } else {
      setTimeout(ok, 0);    // DocumentsTab loads its own data
    }
  }, [tab, answerFilter, answerQuery, convSurface, convFlagged, convArchived]);

  const refreshAll = useCallback(() => {
    setTabInfo(null);
    loadSummary();
    loadTab();
  }, [loadSummary, loadTab]);

  useEffect(() => { loadSummary(); }, [loadSummary]);
  useEffect(() => { if (!denied) loadTab(); }, [loadTab, denied]);

  // ── Side panels ──────────────────────────────────────────────────────────
  const [editor, setEditor] = useState<{ open: boolean; uid: string | null; prefill?: AnswerPrefill }>({ open: false, uid: null });
  const [convView, setConvView] = useState<{ open: boolean; uid: string | null; focus?: string | null }>({ open: false, uid: null });
  const [openDoc, setOpenDoc] = useState<string | null>(null);

  const openItem = (item: WaswaQueueItem) => {
    if (item.item_kind === "flag") {
      setConvView({ open: true, uid: item.conversation_uid, focus: item.message_uid });
    } else if (item.item_kind === "approval" || item.item_kind === "recheck") {
      setEditor({ open: true, uid: item.item_uid });
    } else {
      setOpenDoc(item.item_uid);
      setTab("documents");
    }
  };

  // ── Match tester ─────────────────────────────────────────────────────────
  const [testQ, setTestQ] = useState("");
  const [testAudience, setTestAudience] = useState<"everyone" | "staff">("everyone");
  const [testResult, setTestResult] = useState<WaswaAnswer[] | null>(null);
  const runTest = () => {
    if (!testQ.trim()) return;
    previewWaswaMatch(testQ.trim(), testAudience)
      .then((r) => setTestResult(r.data.matches))
      .catch((e) => setTabError(errText(e)));
  };

  // ── Row actions ──────────────────────────────────────────────────────────
  // One action per row at a time: the row's buttons are disabled until the
  // server answers, so a double click cannot send it twice.
  const [busyRow, setBusyRow] = useState<string | null>(null);
  const act = (row: string, work: () => Promise<unknown>, msg: string) => {
    if (busyRow) return;
    setBusyRow(row);
    setTabError(null);
    setTabInfo(null);
    work()
      // Not refreshAll: that clears the message just set.
      .then(() => { setTabInfo(msg); loadSummary(); loadTab(); })
      .catch((e) => setTabError(errText(e)))
      .finally(() => setBusyRow(null));
  };
  const short = (s: string | null | undefined) => {
    const t = (s ?? "").trim();
    return t.length > 60 ? `“${t.slice(0, 57)}…”` : `“${t}”`;
  };

  /** The server refuses an approval by the author; don't offer it. */
  const mine = (owner: string | null | undefined) => !!owner && owner === myAccountUid;

  const queueActions = (item: WaswaQueueItem) => {
    const busy = busyRow !== null;
    const row = `queue-${item.item_uid}`;
    const open = <Btn kind="blue" disabled={busy} onClick={() => openItem(item)}>{item.item_kind === "flag" ? "Review" : "Open"}</Btn>;
    switch (item.item_kind) {
      case "flag":
        return (
          <>
            <Btn kind="primary" disabled={busy}
              onClick={() => setEditor({
                open: true, uid: null,
                prefill: { question: item.title ?? "", feedback_uid: item.item_uid, note: item.note ?? undefined, wrongAnswer: item.detail ?? undefined },
              })}>
              Write correction
            </Btn>
            <ConfirmAction label="Dismiss" placeholder="Why it isn't a problem" disabled={busy}
              onConfirm={(note) => act(row, () => resolveWaswaFeedback(item.item_uid, "dismissed", note), `Flag on ${short(item.title)} dismissed.`)} />
            {open}
          </>
        );
      case "approval":
        return (
          <>
            {canApprove && (!mine(item.owner) || canSelfApprove) && (
              <>
                <Btn kind="primary" disabled={busy}
                  onClick={() => act(row, () => decideWaswaAnswer(item.item_uid, "approve"), `Approval recorded for ${short(item.title)}.`)}>
                  Approve
                </Btn>
                <ConfirmAction label="Reject" placeholder="What the author should fix" disabled={busy}
                  onConfirm={(note) => act(row, () => decideWaswaAnswer(item.item_uid, "reject", note), `${short(item.title)} rejected.`)} />
              </>
            )}
            {open}
          </>
        );
      case "recheck":
        return (
          <>
            {/* The server refuses a non-administrator author of a policy
                correction; queue rows don't say which kind this is, so such an
                author confirms from the editor, which does. */}
            {canApprove && (!mine(item.owner) || canSelfApprove) && (
              <Btn kind="primary" disabled={busy}
                onClick={() => act(row, () => confirmWaswaAnswer(item.item_uid), `${short(item.title)} confirmed; review date moved on.`)}>
                Still correct
              </Btn>
            )}
            <ConfirmAction label="Retire" placeholder="Reason, e.g. policy changed" disabled={busy}
              onConfirm={(reason) => act(row, () => retireWaswaAnswer(item.item_uid, reason), `${short(item.title)} retired.`)} />
            {open}
          </>
        );
      case "document":
        return (
          <>
            {canApprove && (!mine(item.owner) || canSelfApprove) && (
              <Btn kind="primary" disabled={busy}
                onClick={() => act(row, () => reviewWaswaSource(item.item_uid, "approve"), `${item.title}: approved.`)}>
                Approve
              </Btn>
            )}
            {/* Rejecting a document needs its passages in view, so it happens in the panel. */}
            {open}
          </>
        );
      default:
        return open;
    }
  };

  const answerActions = (a: WaswaAnswer) => {
    const busy = busyRow !== null;
    const row = `answer-${a.answer_uid}`;
    const q = short(a.question);
    const isAuthor = mine(a.authored_by);
    return (
      <>
        <Btn kind="blue" disabled={busy} onClick={() => setEditor({ open: true, uid: a.answer_uid })}>
          {a.status === "retired" ? "View" : "Edit"}
        </Btn>
        {(a.status === "draft" || a.status === "rejected") && (
          <Btn kind="primary" disabled={busy}
            onClick={() => act(row, () => submitWaswaAnswer(a.answer_uid), `${q} submitted for approval.`)}>
            Submit
          </Btn>
        )}
        {a.status === "pending" && canApprove && (!isAuthor || canSelfApprove)
          && !a.decisions?.some((d) => d.decision === "approve" && d.by === myAccountUid && d.current !== false) && (
          <>
            <Btn kind="primary" disabled={busy}
              onClick={() => act(row, () => decideWaswaAnswer(a.answer_uid, "approve"), `Approval recorded for ${q}.`)}>
              Approve
            </Btn>
            <ConfirmAction label="Reject" placeholder="What the author should fix" disabled={busy}
              onConfirm={(note) => act(row, () => decideWaswaAnswer(a.answer_uid, "reject", note), `${q} rejected.`)} />
          </>
        )}
        {a.status === "draft" && !a.submitted_at && (isAuthor || canSelfApprove) ? (
          <ConfirmAction label="Delete" confirmLabel="Delete for good" disabled={busy}
            onConfirm={() => act(row, () => deleteWaswaAnswer(a.answer_uid), `Draft ${q} deleted.`)} />
        ) : a.status !== "retired" && (
          <ConfirmAction label="Retire" placeholder="Reason, e.g. policy changed" disabled={busy}
            onConfirm={(reason) => act(row, () => retireWaswaAnswer(a.answer_uid, reason), `${q} retired.`)} />
        )}
      </>
    );
  };

  const conversationActions = (c: WaswaConversationRow) => {
    const busy = busyRow !== null;
    const row = `conv-${c.conversation_uid}`;
    const q = short(c.first_question || "(no question)");
    return (
      <>
        <Btn kind="blue" disabled={busy} onClick={() => setConvView({ open: true, uid: c.conversation_uid })}>Open</Btn>
        {canApprove && (c.status === "archived" ? (
          <Btn disabled={busy}
            onClick={() => act(row, () => restoreWaswaConversation(c.conversation_uid), `${q} restored.`)}>
            Restore
          </Btn>
        ) : (
          <ConfirmAction label="Archive" placeholder="Reason, e.g. test chat" disabled={busy}
            onConfirm={(reason) => act(row, () => archiveWaswaConversation(c.conversation_uid, reason), `${q} archived. Tick "Archived" to see it again.`)} />
        ))}
      </>
    );
  };

  // ── Render ───────────────────────────────────────────────────────────────
  if (denied) {
    return (
      <div className="p-6 max-w-[720px]">
        <h1 className="font-black text-[18px] text-[#111B21]">Waswa AI Console</h1>
        <div className="mt-3">
          <Notice tone="amber">
            You don't have access to the Waswa review tools yet. Ask an administrator to give your
            role the <b>waswa.review</b> permission (and <b>waswa.approve</b> if you sign off corrections).
          </Notice>
        </div>
      </div>
    );
  }

  const flagged30 = (summary?.last_30_days.feedback.wrong ?? 0) + (summary?.last_30_days.feedback.unhelpful ?? 0);
  const answered30 = summary?.last_30_days.answers ?? 0;

  return (
    // flex-1 + min-h-0 + overflow-y-auto: the app shell is a height-constrained
    // flex row with overflow-hidden, so a page that does not declare itself a
    // scroll container simply gets cut off — which is what was slicing the tab
    // labels in half. AegisDashboardPage already does this; this page did not.
    <div className="flex-1 min-h-0 min-w-0 overflow-y-auto p-4 md:p-6 flex flex-col gap-4">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-black text-[18px] text-[#111B21]">Waswa AI Console</h1>
          <p className="text-[12px] text-[#667781] mt-0.5 max-w-[640px]">
            Review what Waswa told people, correct what it got wrong, and decide what it may read.
            Corrections go live on mobile, the CMS and the tracking console once approved.
          </p>
        </div>
        <div className="flex gap-2">
          <Btn onClick={refreshAll}>Refresh</Btn>
          <Btn kind="primary" onClick={() => setEditor({ open: true, uid: null })}>New correction</Btn>
        </div>
      </div>

      {pageError && <Notice tone="red">{pageError}</Notice>}
      {apiMissing !== null && (
        <Notice tone="red">
          <b>The Waswa console can't reach its backend.</b> The API at{" "}
          <code className="font-mono">{API_BASE || "(VITE_API_BASE_URL not set)"}</code> answered
          {apiMissing ? ` HTTP ${apiMissing}` : " with a non-JSON page"} for the console endpoints, which
          means it is not running the Waswa AI backend (navas-core-apis, waswa-ai branch).
          <br />
          For local work, set <code className="font-mono">VITE_API_BASE_URL=http://localhost:5000</code> in
          the CMS <code className="font-mono">.env</code>, restart <code className="font-mono">npm run dev</code> and
          sign in again. For the live CMS, deploy the waswa-ai branch and run migrations 041 and 042 there.
        </Notice>
      )}

      {/* KPIs */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        <Stat label="Waiting for review" value={summary?.queue_total ?? "—"}
          tone={(summary?.queue_total ?? 0) > 0 ? "#B91C1C" : "#111B21"} sub="flags, approvals, rechecks, documents" />
        <Stat label="Flagged answers" value={summary?.queue.flag ?? "—"} sub="open or in review" />
        <Stat label="Awaiting approval" value={summary?.queue.approval ?? "—"}
          sub={!summary ? "corrections to sign off" : canApprove ? "you can approve" : "needs waswa.approve"} />
        <Stat label="Live corrections" value={summary ? (summary.corrections.approved ?? 0) : "—"} sub="checked before documents" />
        <Stat label="Answers · 30 days" value={summary ? answered30 : "—"}
          sub={!summary ? "answers given by Waswa"
            : answered30 ? `${flagged30} flagged (${Math.round((flagged30 / answered30) * 100)}%)` : "no answers yet"} />
      </div>

      {/* Tabs */}
      <div className="shrink-0 flex gap-1 border-b border-[#E9EDEF] overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {TABS.map((t) => (
          <button key={t.id} onClick={() => setTab(t.id)}
            className={`h-9 px-3 text-[12px] font-extrabold bg-transparent cursor-pointer whitespace-nowrap -mb-px
              border-0 border-b-2 border-solid
              ${tab === t.id ? "text-[#075E54] border-[#25D366]" : "text-[#667781] border-transparent hover:text-[#111B21]"}`}>
            {t.label}
            {t.id === "queue" && (summary?.queue_total ?? 0) > 0 && (
              <span className="ml-1.5 rounded-full bg-[#EF4444] text-white text-[10px] px-1.5 py-0.5">{summary?.queue_total}</span>
            )}
          </button>
        ))}
      </div>

      {tabError && <Notice tone="red">{tabError}</Notice>}
      {tabInfo && <Notice tone="green">{tabInfo}</Notice>}

      {/* ── Queue ─────────────────────────────────────────────────────────── */}
      {tab === "queue" && (
        <div className="border border-[#E9EDEF] rounded-xl bg-white divide-y divide-[#E9EDEF] overflow-y-auto max-h-[min(60vh,560px)]">
          {loading && !queue.length && <Empty>Loading…</Empty>}
          {!loading && !queue.length && !tabError && apiMissing === null && (
            <Empty>Nothing is waiting. New flags from any platform will appear here.</Empty>
          )}
          {!loading && !queue.length && (tabError || apiMissing !== null) && (
            <Empty>The queue could not be loaded.</Empty>
          )}
          {queue.map((item) => (
            <div key={`${item.item_kind}-${item.item_uid}`} className="px-4 py-3 flex flex-col md:flex-row md:items-center gap-2 md:gap-4">
              <div className="flex items-center gap-1.5 md:w-[190px] shrink-0">
                <Pill tone={kindLabel[item.item_kind].tone}>{kindLabel[item.item_kind].label}</Pill>
                {item.card.badge === "HIC" && <Pill tone="red">2 approvers</Pill>}
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-[12px] font-extrabold text-[#111B21] truncate">{item.title || "(no question recorded)"}</div>
                <div className="text-[11px] text-[#667781] truncate">
                  {item.item_kind === "flag" ? (item.note ? `“${item.note}”` : item.detail) : item.note || item.detail}
                </div>
              </div>
              <div className="text-[11px] text-[#667781] md:w-[140px] shrink-0">
                {item.surface && <span className="mr-1">{item.surface} ·</span>}{when(item.raised_at)}
              </div>
              <div className="flex flex-wrap gap-1.5 shrink-0 md:justify-end">{queueActions(item)}</div>
            </div>
          ))}
        </div>
      )}

      {/* ── Corrections ───────────────────────────────────────────────────── */}
      {tab === "answers" && (
        // The tester sits beside the table only when there is room for both;
        // otherwise it would squeeze the Actions column off-screen.
        <div className="grid grid-cols-1 2xl:grid-cols-[1fr_320px] gap-4 min-w-0">
          <div className="flex flex-col gap-3 min-w-0">
            <div className="flex flex-wrap gap-2 items-center">
              {ANSWER_FILTERS.map((f) => (
                <button key={f.id || "all"} onClick={() => setAnswerFilter(f.id)}
                  className={`h-8 px-3 rounded-full text-[11px] font-extrabold border cursor-pointer
                    ${answerFilter === f.id ? "bg-[#075E54] text-white border-[#075E54]" : "bg-white text-[#111B21] border-[#E9EDEF] hover:bg-[#F0F2F5]"}`}>
                  {f.label}
                </button>
              ))}
              <input className={`${inputCls} max-w-[220px] h-8 py-0`} placeholder="Search corrections"
                value={answerSearch} onChange={(e) => setAnswerSearch(e.target.value)} />
            </div>

            <div className="border border-[#E9EDEF] rounded-xl bg-white overflow-x-auto overflow-y-auto max-h-[min(60vh,560px)]">
              <table className="w-full text-[12px] min-w-[860px]">
                {/* Sticky, because the table now scrolls inside itself. */}
                <thead className="sticky top-0 z-10 bg-white">
                  <tr className="text-left text-[10px] uppercase tracking-wide text-[#667781] border-b border-[#E9EDEF]">
                    <th className="px-3 py-2 font-extrabold">Question</th>
                    <th className="px-3 py-2 font-extrabold">Status</th>
                    <th className="px-3 py-2 font-extrabold">Who sees it</th>
                    <th className="px-3 py-2 font-extrabold text-right">Matched</th>
                    <th className="px-3 py-2 font-extrabold">Review by</th>
                    <th className="px-3 py-2 font-extrabold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {!answers.length && (
                    <tr><td colSpan={6}><Empty>{loading ? "Loading…" : tabError || apiMissing !== null ? "Corrections could not be loaded." : "No corrections here yet."}</Empty></td></tr>
                  )}
                  {answers.map((a) => {
                    const due = a.status === "approved" && a.review_due && new Date(a.review_due) <= new Date();
                    return (
                      <tr key={a.answer_uid} onClick={() => setEditor({ open: true, uid: a.answer_uid })}
                        className="border-b border-[#F0F2F5] last:border-0 hover:bg-[#F8F9FA] cursor-pointer">
                        <td className="px-3 py-2.5 max-w-[360px]">
                          <div className="font-extrabold text-[#111B21] truncate">{a.question}</div>
                          <div className="text-[11px] text-[#667781] truncate">{a.answer}</div>
                        </td>
                        <td className="px-3 py-2.5">
                          <div className="flex flex-wrap gap-1">
                            <Pill tone={statusTone[a.status]}>{a.status}</Pill>
                            {a.sensitivity === "policy" && <Pill tone="red">policy</Pill>}
                            {a.needs_recheck && <Pill tone="amber">recheck</Pill>}
                            {a.version > 1 && <Pill>v{a.version}</Pill>}
                          </div>
                        </td>
                        <td className="px-3 py-2.5 whitespace-nowrap">
                          {a.audience === "everyone" ? "Customers + staff" : "Staff only"}
                          {a.country_scope && <span className="text-[#667781]"> · {a.country_scope}</span>}
                        </td>
                        <td className="px-3 py-2.5 text-right tabular-nums">{a.match_count}</td>
                        <td className={`px-3 py-2.5 whitespace-nowrap ${due ? "text-[#B91C1C] font-extrabold" : ""}`}>{day(a.review_due)}</td>
                        {/* The row opens the editor; the buttons must not. */}
                        <td className="px-3 py-2 cursor-default" onClick={(e) => e.stopPropagation()}>
                          <div className="flex flex-wrap gap-1.5 justify-end">{answerActions(a)}</div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Match tester */}
          <div className="border border-[#E9EDEF] rounded-xl bg-white p-3 flex flex-col gap-2.5 h-fit">
            <div className="font-black text-[13px] text-[#111B21]">Test a question</div>
            <div className="text-[11px] text-[#667781]">
              See which live correction Waswa would use. Only approved corrections can match.
            </div>
            <input className={inputCls} placeholder="e.g. how do I top up tokens" value={testQ}
              onChange={(e) => setTestQ(e.target.value)} onKeyDown={(e) => e.key === "Enter" && runTest()} />
            <div className="flex gap-2 items-center">
              <select className={`${inputCls} flex-1`} value={testAudience}
                onChange={(e) => setTestAudience(e.target.value as "everyone" | "staff")}>
                <option value="everyone">As a customer</option>
                <option value="staff">As staff</option>
              </select>
              <Btn kind="blue" onClick={runTest} disabled={!testQ.trim()}>Test</Btn>
            </div>
            {testResult && !testResult.length && (
              <Notice>No live correction matches. Waswa would answer from documents and data.</Notice>
            )}
            {testResult?.map((m) => (
              <button key={m.answer_uid} onClick={() => setEditor({ open: true, uid: m.answer_uid })}
                className="text-left rounded-lg border border-[#E9EDEF] px-2.5 py-2 bg-white hover:bg-[#F8F9FA] cursor-pointer">
                <div className="text-[12px] font-extrabold text-[#111B21]">{m.question}</div>
                <div className="text-[10px] text-[#667781]">matched on {m.matched_on} · score {m.score}</div>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* ── Conversations ─────────────────────────────────────────────────── */}
      {tab === "conversations" && (
        <div className="flex flex-col gap-3">
          <div className="flex flex-wrap gap-2 items-center">
            <select className={`${inputCls} max-w-[180px] h-8 py-0`} value={convSurface} onChange={(e) => setConvSurface(e.target.value)}>
              <option value="">All platforms</option>
              <option value="mobile">OLIWA mobile</option>
              <option value="cms">CMS</option>
              <option value="console">Tracking console</option>
            </select>
            <label className="flex items-center gap-1.5 text-[12px] text-[#111B21] cursor-pointer">
              <input type="checkbox" checked={convFlagged} onChange={(e) => setConvFlagged(e.target.checked)} />
              Only flagged
            </label>
            <label className="flex items-center gap-1.5 text-[12px] text-[#111B21] cursor-pointer">
              <input type="checkbox" checked={convArchived} onChange={(e) => setConvArchived(e.target.checked)} />
              Archived
            </label>
          </div>
          <div className="border border-[#E9EDEF] rounded-xl bg-white divide-y divide-[#E9EDEF] overflow-y-auto max-h-[min(60vh,560px)]">
            {!convs.length && <Empty>{loading ? "Loading…" : tabError || apiMissing !== null ? "Conversations could not be loaded." : convArchived ? "No archived conversations." : "No conversations match."}</Empty>}
            {convs.map((c) => (
              <div key={c.conversation_uid}
                className="px-4 py-3 flex flex-col md:flex-row md:items-center gap-2 md:gap-4 bg-white hover:bg-[#F8F9FA]">
                <button onClick={() => setConvView({ open: true, uid: c.conversation_uid })}
                  className="min-w-0 flex-1 text-left bg-transparent border-none p-0 cursor-pointer">
                  <div className="text-[12px] font-extrabold text-[#111B21] truncate">{c.first_question || "(no question)"}</div>
                  <div className="text-[11px] text-[#667781]" title={c.account_uid}>{ownerLabel(c)} · {c.messages} {c.messages === 1 ? "message" : "messages"}</div>
                </button>
                <div className="flex items-center gap-1.5 shrink-0">
                  <Pill tone="blue">{c.surface}</Pill>
                  {c.status === "archived" && <Pill>archived</Pill>}
                  {c.flags > 0 && <Pill tone="red">{c.flags} flagged</Pill>}
                  <span className="text-[11px] text-[#667781] w-[110px] text-right">{when(c.last_activity_at)}</span>
                </div>
                <div className="flex flex-wrap gap-1.5 shrink-0 md:justify-end">{conversationActions(c)}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ── Documents ─────────────────────────────────────────────────────── */}
      {tab === "documents" && (
        <DocumentsTab canApprove={canApprove} canSelfApprove={canSelfApprove}
          myAccountUid={myAccountUid} onChanged={loadSummary}
          openSourceUid={openDoc} onOpened={() => setOpenDoc(null)} />
      )}

      <AnswerEditor
        open={editor.open}
        answerUid={editor.uid}
        prefill={editor.prefill}
        canApprove={canApprove}
        isAdmin={isAdmin}
        myAccountUid={myAccountUid}
        onClose={() => setEditor({ open: false, uid: null })}
        onChanged={refreshAll}
      />
      <ConversationView
        open={convView.open}
        conversationUid={convView.uid}
        focusMessageUid={convView.focus}
        onClose={() => setConvView({ open: false, uid: null })}
        onWriteCorrection={(prefill) => {
          setConvView({ open: false, uid: null });
          setEditor({ open: true, uid: null, prefill });
        }}
        onChanged={refreshAll}
      />
    </div>
  );
}
