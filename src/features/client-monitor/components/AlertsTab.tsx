import { useState } from "react";
import type { MonitorAlert, MonitorAlertKind } from "../../../api/types/monitor.types";
import { useMonitorAlerts } from "../useMonitorAlerts";
import { KIND_LABEL } from "../format";
import { AlertList } from "./AlertList";

type Filter = "all" | "unread" | MonitorAlertKind;

interface Props {
  search: string;
  onOpen: (alert: MonitorAlert) => void;
}

/** Every driver and fuel alert of the last 30 days, across all clients. */
export function AlertsTab({ search, onOpen }: Props) {
  const { alerts, loading, error, unread, isUnread, markAllSeen, desktop, setDesktop } = useMonitorAlerts();
  const [filter, setFilter] = useState<Filter>("all");

  const kinds = (Object.keys(KIND_LABEL) as MonitorAlertKind[]).filter((k) => alerts.some((a) => a.kind === k));
  const q = search.trim().toLowerCase();
  const shown = alerts.filter((a) =>
    (filter === "all" || (filter === "unread" ? isUnread(a.id) : a.kind === filter))
    && (!q || [a.client_name, a.driver_name, a.vehicle_name, a.detail].some((v) => (v ?? "").toLowerCase().includes(q))));

  return (
    <div className="bg-white border border-[#E9EDEF] rounded-xl overflow-hidden">
      <div className="px-4 py-3 border-b border-[#E9EDEF] flex flex-wrap items-center gap-2">
        <div className="mr-2">
          <div className="font-black text-[13px] text-[#111B21]">Alerts</div>
          <div className="text-[11px] text-[#667781]">
            Fuel refills, fuel losses, voided refills and driver permits, for every client. Checked every minute.
          </div>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {(["all", "unread", ...kinds] as Filter[]).map((f) => (
            <button key={f} onClick={() => setFilter(f)}
              className={`h-7 px-2.5 rounded-full text-[10px] font-black border-none cursor-pointer ${
                filter === f ? "bg-[#128C7E] text-white" : "bg-[#F0F2F5] text-[#667781] hover:bg-[#E9EDEF]"}`}>
              {f === "all" ? `All (${alerts.length})` : f === "unread" ? `Unread (${unread})` : `${KIND_LABEL[f]} (${alerts.filter((a) => a.kind === f).length})`}
            </button>
          ))}
        </div>
        <div className="ml-auto flex items-center gap-2">
          {desktop !== "unsupported" && (
            <button onClick={() => setDesktop(desktop !== "on")} disabled={desktop === "blocked"}
              title={desktop === "blocked" ? "Notifications are blocked for this site in your browser's settings." : undefined}
              className="h-8 px-3 rounded-lg border border-[#E9EDEF] bg-white text-[11px] font-extrabold text-[#111B21] cursor-pointer disabled:opacity-50 disabled:cursor-default">
              {desktop === "on" ? "Desktop notifications: on" : desktop === "blocked" ? "Desktop notifications blocked" : "Turn on desktop notifications"}
            </button>
          )}
          {unread > 0 && (
            <button onClick={markAllSeen}
              className="h-8 px-3 rounded-lg border border-[#E9EDEF] bg-white text-[11px] font-extrabold text-[#111B21] cursor-pointer">
              Mark all read
            </button>
          )}
        </div>
      </div>

      {error ? (
        <div className="px-4 py-4 text-[12px] text-[#DC2626] font-black">{error}</div>
      ) : loading && alerts.length === 0 ? (
        <div className="px-4 py-4 text-[12px] text-[#667781]">Loading alerts...</div>
      ) : shown.length === 0 ? (
        <div className="px-4 py-4 text-[12px] text-[#667781]">{alerts.length === 0 ? "No alerts in the last 30 days." : "No alerts match."}</div>
      ) : (
        <AlertList alerts={shown} isUnread={isUnread} onOpen={onOpen} />
      )}
    </div>
  );
}
