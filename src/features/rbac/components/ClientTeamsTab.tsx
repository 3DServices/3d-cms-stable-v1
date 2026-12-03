import { useCallback, useEffect, useState } from "react";
import { getClientTeamSummary } from "../../../api";
import type { ClientTeamSummary } from "../../../api";
import { ClientTeamCard } from "./ClientTeamCard";

interface Props {
  /** The page's search box: filters clients by name or ID. */
  search: string;
  /** The client whose team is open, if any. */
  selectedClientUid: string | null;
  onSelectClient: (clientUid: string) => void;
  /** Bumped by the page's Refresh button. */
  reloadSignal: number;
  /** Called after a role changes, so the page can refresh its other lists. */
  onChanged: () => void;
}

type Filter = "all" | "no-admin" | "older";

const FILTERS: { key: Filter; label: string }[] = [
  { key: "all", label: "All" },
  { key: "no-admin", label: "No administrator" },
  { key: "older", label: "Older roles" },
];

/** A company with logins but nobody active who can manage its team. */
function lacksAdmin(c: ClientTeamSummary): boolean {
  return c.logins > 0 && c.active_admins === 0;
}

function matches(c: ClientTeamSummary, filter: Filter, search: string): boolean {
  if (filter === "no-admin" && !lacksAdmin(c)) return false;
  if (filter === "older" && c.older_roles === 0) return false;
  const q = search.trim().toLowerCase();
  return !q || c.client_name.toLowerCase().includes(q) || c.client_uid.toLowerCase().includes(q);
}

/**
 * Client Teams: staff pick a client and manage the OLIWA team roles of its
 * logins. The list on the left flags companies with no active administrator
 * and logins still on older roles; the team itself is ClientTeamCard.
 */
export function ClientTeamsTab({ search, selectedClientUid, onSelectClient, reloadSignal, onChanged }: Props) {
  const [clients, setClients] = useState<ClientTeamSummary[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>("all");
  const [summaryKey, setSummaryKey] = useState(0);

  useEffect(() => {
    let live = true;
    getClientTeamSummary()
      .then((res) => { if (live) { setClients(res.data ?? []); setError(null); } })
      .catch((err) => {
        const e = err as { apiMessage?: string; message?: string } | null;
        if (live) setError(e?.apiMessage ?? e?.message ?? "Couldn't load the clients.");
      });
    return () => { live = false; };
  }, [reloadSignal, summaryKey]);

  // A role change alters the counts in the list as well as the team.
  const handleChanged = useCallback(() => { setSummaryKey((k) => k + 1); onChanged(); }, [onChanged]);

  const shown = (clients ?? []).filter((c) => matches(c, filter, search));
  const counts: Record<Filter, number> = {
    all: clients?.length ?? 0,
    "no-admin": clients?.filter(lacksAdmin).length ?? 0,
    older: clients?.filter((c) => c.older_roles > 0).length ?? 0,
  };

  return (
    <div className="grid grid-cols-[320px_1fr] gap-3 items-start">
      {/* ── Client list ─────────────────────────────────────────── */}
      <div className="bg-white border border-[#E9EDEF] rounded-xl overflow-hidden">
        <div className="px-3 py-2.5 border-b border-[#E9EDEF] flex flex-col gap-2">
          <div className="font-black text-[13px] text-[#111B21]">Clients</div>
          <div className="flex flex-wrap gap-1.5">
            {FILTERS.map((f) => (
              <button
                key={f.key}
                onClick={() => setFilter(f.key)}
                className={`h-7 px-2.5 rounded-full text-[10px] font-black border-none cursor-pointer transition-all ${
                  filter === f.key ? "bg-[#128C7E] text-white" : "bg-[#F0F2F5] text-[#667781] hover:bg-[#E9EDEF]"
                }`}
              >
                {f.label} ({counts[f.key]})
              </button>
            ))}
          </div>
        </div>

        {error ? (
          <div className="px-3 py-4 text-[12px] text-[#DC2626] font-black">{error}</div>
        ) : clients === null ? (
          <div className="px-3 py-4 text-[12px] text-[#667781]">Loading clients...</div>
        ) : shown.length === 0 ? (
          <div className="px-3 py-4 text-[12px] text-[#667781]">No clients match.</div>
        ) : (
          <div className="max-h-[560px] overflow-y-auto">
            {shown.map((c) => {
              const selected = c.client_uid === selectedClientUid;
              return (
                <button
                  key={c.client_uid}
                  onClick={() => onSelectClient(c.client_uid)}
                  className={`w-full text-left px-3 py-2.5 border-0 border-b border-[#E9EDEF] last:border-b-0 cursor-pointer transition-all ${
                    selected ? "bg-[#EAF7F3]" : "bg-white hover:bg-[#F8FAFC]"
                  }`}
                >
                  <div className={`text-[12px] font-black truncate ${selected ? "text-[#075E54]" : "text-[#111B21]"}`}>
                    {c.client_name || c.client_uid}
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[10px]">
                    <span className="text-[#667781]">{c.logins} login{c.logins === 1 ? "" : "s"}</span>
                    {lacksAdmin(c) && (
                      <span className="px-1.5 py-0.5 rounded-full bg-[#FFFBEB] text-[#92400E] font-black">No administrator</span>
                    )}
                    {c.older_roles > 0 && (
                      <span className="px-1.5 py-0.5 rounded-full bg-[#F0F2F5] text-[#667781] font-black">
                        {c.older_roles} older role{c.older_roles === 1 ? "" : "s"}
                      </span>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* ── Selected client's team ──────────────────────────────── */}
      {selectedClientUid ? (
        <ClientTeamCard
          key={selectedClientUid}
          clientUid={selectedClientUid}
          reloadSignal={reloadSignal}
          onChanged={handleChanged}
        />
      ) : (
        <div className="bg-white border border-[#E9EDEF] rounded-xl px-4 py-10 text-center text-[12px] text-[#667781]">
          Choose a client to see its logins and give them OLIWA team roles.
        </div>
      )}
    </div>
  );
}
