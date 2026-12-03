import { Fragment, useCallback, useEffect, useState } from "react";
import { getClientFuelIssues, getClientFuelSummary, getFuelReceipt } from "../../../api/services/monitor.service";
import type { MonitorFuelFilters, MonitorFuelIssue, MonitorFuelSummary } from "../../../api/types/monitor.types";
import { litres, REVIEW_LABEL, REVIEW_STYLE, titleCase, ugx, when } from "../format";
import { PhotoViewer } from "./PhotoViewer";

type Review = NonNullable<MonitorFuelFilters["review"]>;

const REVIEWS: { key: Review; label: string }[] = [
  { key: "", label: "All" },
  { key: "open", label: "Waiting for review" },
  { key: "confirmed_loss", label: "Loss confirmed" },
  { key: "explained", label: "Explained" },
];

interface Props {
  clientUid: string;
  reloadSignal: number;
  onClientName?: (clientUid: string, name: string) => void;
}

function today(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function monthStart(): string {
  return today().slice(0, 8) + "01";
}

function Tile({ label, value, tone }: { label: string; value: string; tone?: "red" | "amber" }) {
  const color = tone === "red" ? "text-[#B00020]" : tone === "amber" ? "text-[#92400E]" : "text-[#111B21]";
  return (
    <div className="bg-white border border-[#E9EDEF] rounded-xl px-3 py-2.5 min-w-0">
      <div className="text-[10px] font-black text-[#667781] uppercase tracking-wide">{label}</div>
      <div className={`text-[16px] font-black ${color} truncate`}>{value}</div>
    </div>
  );
}

function Field({ label, value }: { label: string; value: string | null | undefined }) {
  return (
    <div className="min-w-0">
      <div className="text-[10px] font-black text-[#667781] uppercase tracking-wide">{label}</div>
      <div className="text-[12px] text-[#111B21] break-words">{value || "—"}</div>
    </div>
  );
}

/** One client's fuel refills: totals for the period, and each refill with its checks and review. Read-only. */
export function ClientFuelTab({ clientUid, reloadSignal, onClientName }: Props) {
  const [from, setFrom] = useState(monthStart);
  const [to, setTo] = useState(today);
  const [review, setReview] = useState<Review>("");
  const [withVoided, setWithVoided] = useState(false);
  const [issues, setIssues] = useState<MonitorFuelIssue[] | null>(null);
  const [summary, setSummary] = useState<MonitorFuelSummary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [receiptOf, setReceiptOf] = useState<MonitorFuelIssue | null>(null);

  useEffect(() => {
    let live = true;
    const filters: MonitorFuelFilters = { from, to, review, ...(withVoided ? { voided: "include" as const } : {}) };
    getClientFuelIssues(clientUid, filters)
      .then((res) => {
        if (!live) return;
        setIssues(res.data?.issues ?? []);
        setError(null);
        if (res.data?.client_name) onClientName?.(clientUid, res.data.client_name);
      })
      .catch((err) => {
        const e = err as { apiMessage?: string; message?: string } | null;
        if (live) setError(e?.apiMessage ?? e?.message ?? "Couldn't load the fuel refills.");
      });
    getClientFuelSummary(clientUid, from, to)
      .then((res) => { if (live) setSummary(res.data ?? null); })
      .catch(() => { if (live) setSummary(null); });
    return () => { live = false; };
  }, [clientUid, from, to, review, withVoided, reloadSignal, onClientName]);

  const loadReceipt = useCallback(
    () => (receiptOf ? getFuelReceipt(clientUid, receiptOf.issue_uid) : Promise.resolve(null)),
    [clientUid, receiptOf],
  );

  const t = summary?.totals;

  return (
    <div className="flex flex-col gap-3">
      <div className="bg-white border border-[#E9EDEF] rounded-xl px-4 py-3 flex flex-wrap items-center gap-3">
        <label className="flex items-center gap-1.5 text-[11px] text-[#667781] font-bold">
          From
          <input type="date" value={from} max={to} onChange={(e) => e.target.value && setFrom(e.target.value)}
            className="h-8 rounded-lg border border-[#E9EDEF] px-2 text-[12px] text-[#111B21]" />
        </label>
        <label className="flex items-center gap-1.5 text-[11px] text-[#667781] font-bold">
          To
          <input type="date" value={to} min={from} onChange={(e) => e.target.value && setTo(e.target.value)}
            className="h-8 rounded-lg border border-[#E9EDEF] px-2 text-[12px] text-[#111B21]" />
        </label>
        <div className="flex flex-wrap gap-1.5">
          {REVIEWS.map((r) => (
            <button key={r.key || "all"} onClick={() => setReview(r.key)}
              className={`h-7 px-2.5 rounded-full text-[10px] font-black border-none cursor-pointer ${
                review === r.key ? "bg-[#128C7E] text-white" : "bg-[#F0F2F5] text-[#667781] hover:bg-[#E9EDEF]"}`}>
              {r.label}
            </button>
          ))}
        </div>
        <label className="ml-auto flex items-center gap-1.5 text-[11px] text-[#667781] font-bold cursor-pointer">
          <input type="checkbox" checked={withVoided} onChange={(e) => setWithVoided(e.target.checked)} />
          Show voided refills
        </label>
      </div>

      {t && (
        <div className="grid gap-2 grid-cols-2 md:grid-cols-5">
          <Tile label="Refills" value={String(t.issues)} />
          <Tile label="Litres" value={`${litres(t.litres)} L`} />
          <Tile label="Fuel cost" value={ugx(t.cost)} />
          <Tile label="Waiting for review" value={String(t.open_reviews)} tone={t.open_reviews ? "amber" : undefined} />
          <Tile label="Cost above baseline" value={ugx(t.excess_cost)} tone={t.excess_cost ? "red" : undefined} />
        </div>
      )}

      <div className="bg-white border border-[#E9EDEF] rounded-xl overflow-hidden">
        {error ? (
          <div className="px-4 py-4 text-[12px] text-[#DC2626] font-black">{error}</div>
        ) : issues === null ? (
          <div className="px-4 py-4 text-[12px] text-[#667781]">Loading refills...</div>
        ) : issues.length === 0 ? (
          <div className="px-4 py-4 text-[12px] text-[#667781]">No fuel refills in this period.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-[12px]">
              <thead>
                <tr className="bg-[#F8FAFC] border-b border-[#E9EDEF]">
                  {["Issued", "Vehicle", "Driver", "Litres", "Cost", "Station", "Km/L", "Checks", "Review", ""].map((h, i) => (
                    <th key={i} className="text-left px-3 py-2 font-black text-[#667781] whitespace-nowrap">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {issues.map((f) => {
                  const open = expanded === f.issue_uid;
                  const problems = f.flags.filter((x) => x.kind === "discrepancy");
                  return (
                    <Fragment key={f.issue_uid}>
                      <tr className={`border-b border-[#E9EDEF] hover:bg-[#F8FAFC] ${f.voided ? "opacity-60" : ""}`}>
                        <td className="px-3 py-2 whitespace-nowrap">
                          {when(f.issued_at)}
                          {f.voided && <span className="block text-[10px] font-black text-[#B00020]">Voided</span>}
                        </td>
                        <td className="px-3 py-2 whitespace-nowrap">{f.vehicle_name}</td>
                        <td className="px-3 py-2 whitespace-nowrap">{f.driver_name || <span className="text-[#667781]">None recorded</span>}</td>
                        <td className="px-3 py-2 whitespace-nowrap font-black">
                          {litres(f.litres)}{f.full_tank && <span className="text-[10px] text-[#667781] font-normal"> full</span>}
                        </td>
                        <td className="px-3 py-2 whitespace-nowrap">{ugx(f.total_cost)}</td>
                        <td className="px-3 py-2">{f.station_name || "—"}</td>
                        <td className="px-3 py-2 whitespace-nowrap">{f.km_per_l ?? "—"}</td>
                        <td className="px-3 py-2">
                          {problems.length > 0 ? (
                            <span className="px-1.5 py-0.5 rounded-full text-[10px] font-black bg-[#FFFBEB] text-[#92400E] whitespace-nowrap">
                              {problems.length} problem{problems.length === 1 ? "" : "s"}
                            </span>
                          ) : <span className="text-[#667781] text-[11px]">OK</span>}
                        </td>
                        <td className="px-3 py-2">
                          <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-black whitespace-nowrap ${REVIEW_STYLE[f.review_state]}`}>
                            {REVIEW_LABEL[f.review_state]}
                          </span>
                        </td>
                        <td className="px-3 py-2 text-right whitespace-nowrap">
                          {f.has_receipt && (
                            <button onClick={() => setReceiptOf(f)}
                              className="h-7 px-2.5 rounded-lg border border-[#E9EDEF] bg-white text-[11px] font-extrabold text-[#075E54] cursor-pointer mr-1.5">
                              Receipt
                            </button>
                          )}
                          <button onClick={() => setExpanded(open ? null : f.issue_uid)} aria-expanded={open}
                            className="h-7 px-2.5 rounded-lg border border-[#E9EDEF] bg-white text-[11px] font-extrabold text-[#075E54] cursor-pointer">
                            {open ? "Hide" : "Details"}
                          </button>
                        </td>
                      </tr>
                      {open && (
                        <tr className="border-b border-[#E9EDEF] bg-[#F8FAFC]">
                          <td colSpan={10} className="px-4 py-3">
                            <div className="grid gap-3 grid-cols-2 md:grid-cols-4">
                              <Field label="Fuel type" value={titleCase(f.fuel_type)} />
                              <Field label="Price per litre" value={ugx(f.unit_price)} />
                              <Field label="Payment" value={titleCase(f.payment_method)} />
                              <Field label="Odometer" value={f.odometer_km != null ? `${f.odometer_km.toLocaleString("en-US")} km` : null} />
                              <Field label="Receipt number" value={f.receipt_number} />
                              <Field label="Voucher number" value={f.voucher_number} />
                              <Field label="Vehicle IMEI" value={f.device_imei} />
                              <Field label="Reviewed" value={f.reviewed_at ? when(f.reviewed_at) : null} />
                              <div className="col-span-2"><Field label="Review note" value={f.review_note} /></div>
                              <div className="col-span-2"><Field label="Notes" value={f.notes} /></div>
                              {f.voided && <div className="col-span-2"><Field label="Why it was voided" value={f.void_reason} /></div>}
                              <div className="col-span-2 md:col-span-4">
                                <div className="text-[10px] font-black text-[#667781] uppercase tracking-wide">Checks against the tracker</div>
                                {f.flags.length === 0 ? (
                                  <div className="text-[12px] text-[#111B21]">Nothing to report.</div>
                                ) : (
                                  <ul className="m-0 mt-1 pl-4 text-[12px]">
                                    {f.flags.map((x) => (
                                      <li key={x.code} className={x.kind === "discrepancy" ? "text-[#92400E] font-bold" : "text-[#667781]"}>
                                        {x.message}
                                      </li>
                                    ))}
                                  </ul>
                                )}
                              </div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {receiptOf && (
        <PhotoViewer title={`Receipt — ${receiptOf.vehicle_name}, ${when(receiptOf.issued_at)}`}
          load={loadReceipt} onClose={() => setReceiptOf(null)} />
      )}
    </div>
  );
}
