import { useEffect, useState } from "react";
import { getMonitorOverview } from "../../../api/services/monitor.service";
import type { MonitorClientRow, MonitorOverview } from "../../../api/types/monitor.types";
import { litres, ugx, when } from "../format";

type Filter = "all" | "attention" | "losses" | "reviews" | "permits" | "active";

const FILTERS: { key: Filter; label: string; test: (c: MonitorClientRow) => boolean }[] = [
  { key: "all", label: "All", test: () => true },
  { key: "attention", label: "Needs attention", test: (c) => c.attention > 0 },
  { key: "losses", label: "Fuel losses", test: (c) => c.fuel.confirmed_losses > 0 },
  { key: "reviews", label: "Refills to review", test: (c) => c.fuel.open_reviews > 0 },
  { key: "permits", label: "Permit problems", test: (c) => c.drivers.permits_expired + c.drivers.permits_expiring > 0 },
  { key: "active", label: "Using drivers or fuel", test: (c) => c.drivers.total > 0 || c.fuel.refills > 0 },
];

const PERIODS = [7, 30, 90];

interface Props {
  search: string;
  reloadSignal: number;
  /** drivers.monitor / fuel.monitor: which of a client's tabs this login may open. */
  canDrivers: boolean;
  canFuel: boolean;
  onOpen: (clientUid: string, tab: "drivers" | "fuel") => void;
}

function Badge({ n, label, tone }: { n: number; label: string; tone: "red" | "amber" | "grey" }) {
  if (n <= 0) return null;
  const style = tone === "red" ? "bg-[#FDECEC] text-[#B00020]" : tone === "amber" ? "bg-[#FFFBEB] text-[#92400E]" : "bg-[#F0F2F5] text-[#667781]";
  return <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-black whitespace-nowrap ${style}`}>{n} {label}</span>;
}

/** Every client's drivers and fuel refills at a glance, worst first. */
export function OverviewTable({ search, reloadSignal, canDrivers, canFuel, onOpen }: Props) {
  const [days, setDays] = useState(30);
  const [data, setData] = useState<MonitorOverview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<Filter>("all");

  useEffect(() => {
    let live = true;
    getMonitorOverview(days)
      .then((res) => { if (live) { setData(res.data ?? null); setError(null); } })
      .catch((err) => {
        const e = err as { apiMessage?: string; message?: string } | null;
        if (live) setError(e?.apiMessage ?? e?.message ?? "Couldn't load the clients.");
      });
    return () => { live = false; };
  }, [days, reloadSignal]);

  const clients = data?.clients ?? [];
  const q = search.trim().toLowerCase();
  const test = FILTERS.find((f) => f.key === filter)!.test;
  const shown = clients.filter((c) => test(c)
    && (!q || c.client_name.toLowerCase().includes(q) || c.client_uid.toLowerCase().includes(q)));

  return (
    <div className="bg-white border border-[#E9EDEF] rounded-xl overflow-hidden">
      <div className="px-4 py-3 border-b border-[#E9EDEF] flex flex-wrap items-center gap-2">
        <div className="mr-2">
          <div className="font-black text-[13px] text-[#111B21]">Clients</div>
          <div className="text-[11px] text-[#667781]">
            Drivers today; fuel refills in the last {days} days{data ? ` (${when(data.from, false)} to ${when(data.to, false)})` : ""}.
          </div>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {FILTERS.map((f) => (
            <button key={f.key} onClick={() => setFilter(f.key)}
              className={`h-7 px-2.5 rounded-full text-[10px] font-black border-none cursor-pointer ${
                filter === f.key ? "bg-[#128C7E] text-white" : "bg-[#F0F2F5] text-[#667781] hover:bg-[#E9EDEF]"}`}>
              {f.label} ({clients.filter(f.test).length})
            </button>
          ))}
        </div>
        <label className="ml-auto flex items-center gap-1.5 text-[11px] text-[#667781] font-bold">
          Fuel period
          <select value={days} onChange={(e) => setDays(Number(e.target.value))}
            className="h-7 rounded-lg border border-[#E9EDEF] px-2 text-[12px] text-[#111B21] bg-white">
            {PERIODS.map((p) => <option key={p} value={p}>Last {p} days</option>)}
          </select>
        </label>
      </div>

      {error ? (
        <div className="px-4 py-4 text-[12px] text-[#DC2626] font-black">{error}</div>
      ) : data === null ? (
        <div className="px-4 py-4 text-[12px] text-[#667781]">Loading clients...</div>
      ) : shown.length === 0 ? (
        <div className="px-4 py-4 text-[12px] text-[#667781]">No clients match.</div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-[12px]">
            <thead>
              <tr className="bg-[#F8FAFC] border-b border-[#E9EDEF]">
                {["Client", "Drivers", "Driver alerts", "Refills", "Litres", "Fuel cost", "Fuel alerts", "Last refill", ""].map((h, i) => (
                  <th key={i} className="text-left px-3 py-2 font-black text-[#667781] whitespace-nowrap">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {shown.map((c) => (
                <tr key={c.client_uid} className="border-b border-[#E9EDEF] last:border-0 hover:bg-[#F8FAFC]">
                  <td className="px-3 py-2.5">
                    <div className="font-black text-[#111B21]">{c.client_name}</div>
                    <div className="text-[10px] text-[#667781] font-mono">{c.client_uid}</div>
                  </td>
                  <td className="px-3 py-2.5 text-[#111B21] whitespace-nowrap">
                    {c.drivers.total === 0 ? <span className="text-[#667781]">None</span> : (
                      <>
                        <span className="font-black">{c.drivers.active}</span> active
                        <span className="text-[#667781]"> of {c.drivers.total}</span>
                      </>
                    )}
                  </td>
                  <td className="px-3 py-2.5">
                    <div className="flex flex-wrap gap-1">
                      <Badge n={c.drivers.permits_expired} label="permit expired" tone="red" />
                      <Badge n={c.drivers.permits_expiring} label="permit expiring" tone="amber" />
                      <Badge n={c.drivers.suspended} label="suspended" tone="grey" />
                      <Badge n={c.drivers.active_without_vehicle} label="without vehicle" tone="grey" />
                    </div>
                  </td>
                  <td className="px-3 py-2.5 font-black text-[#111B21]">{c.fuel.refills || <span className="text-[#667781] font-normal">0</span>}</td>
                  <td className="px-3 py-2.5 text-[#111B21] whitespace-nowrap">{c.fuel.refills ? `${litres(c.fuel.litres)} L` : "—"}</td>
                  <td className="px-3 py-2.5 text-[#111B21] whitespace-nowrap">{c.fuel.refills ? ugx(c.fuel.cost) : "—"}</td>
                  <td className="px-3 py-2.5">
                    <div className="flex flex-wrap gap-1">
                      <Badge n={c.fuel.confirmed_losses} label={c.fuel.confirmed_losses === 1 ? "loss" : "losses"} tone="red" />
                      <Badge n={c.fuel.open_reviews} label="to review" tone="amber" />
                    </div>
                  </td>
                  <td className="px-3 py-2.5 text-[#667781] whitespace-nowrap">{when(c.fuel.last_refill_at)}</td>
                  <td className="px-3 py-2.5 whitespace-nowrap text-right">
                    {canDrivers && (
                      <button onClick={() => onOpen(c.client_uid, "drivers")}
                        className="h-7 px-2.5 rounded-lg border border-[#E9EDEF] bg-white text-[11px] font-extrabold text-[#075E54] cursor-pointer mr-1.5">
                        Drivers
                      </button>
                    )}
                    {canFuel && (
                      <button onClick={() => onOpen(c.client_uid, "fuel")}
                        className="h-7 px-2.5 rounded-lg border border-[#E9EDEF] bg-white text-[11px] font-extrabold text-[#075E54] cursor-pointer">
                        Fuel
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
