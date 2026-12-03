import type { MonitorAlert } from "../../../api/types/monitor.types";
import { alertSummary, alertTitle, SEVERITY_STYLE, when } from "../format";

interface Props {
  alerts: MonitorAlert[];
  isUnread: (id: string) => boolean;
  /** Opens the alert's client (and marks the alert seen). */
  onOpen: (alert: MonitorAlert) => void;
  compact?: boolean;
}

/** Driver and fuel alerts, newest first. Unread ones carry a dot. */
export function AlertList({ alerts, isUnread, onOpen, compact = false }: Props) {
  return (
    <ul className="m-0 p-0 list-none">
      {alerts.map((a) => {
        const unread = isUnread(a.id);
        return (
          <li key={a.id} className="border-b border-[#E9EDEF] last:border-b-0">
            <button onClick={() => onOpen(a)}
              className={`w-full text-left px-3 py-2.5 border-0 cursor-pointer flex gap-2.5 items-start ${
                unread ? "bg-[#F5FBFA] hover:bg-[#EAF7F3]" : "bg-white hover:bg-[#F8FAFC]"}`}>
              <span className={`mt-1.5 w-2 h-2 rounded-full shrink-0 ${unread ? "bg-[#128C7E]" : "bg-transparent"}`}
                aria-label={unread ? "Unread" : undefined} />
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-center gap-1.5">
                  <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-black ${SEVERITY_STYLE[a.severity]}`}>
                    {alertTitle(a)}
                  </span>
                  <span className="text-[12px] font-black text-[#111B21] truncate">{a.client_name}</span>
                  <span className="text-[10px] text-[#667781] ml-auto whitespace-nowrap">{when(a.at)}</span>
                </span>
                {alertSummary(a) && (
                  <span className="block text-[11px] text-[#111B21] mt-0.5 truncate">{alertSummary(a)}</span>
                )}
                {a.detail && (
                  <span className={`block text-[11px] text-[#667781] mt-0.5 ${compact ? "truncate" : ""}`}>{a.detail}</span>
                )}
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
