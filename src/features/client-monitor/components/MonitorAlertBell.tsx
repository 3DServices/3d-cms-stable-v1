import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import type { MonitorAlert } from "../../../api/types/monitor.types";
import { alertLink, MONITOR_ROUTE } from "../links";
import { useMonitorAlerts } from "../useMonitorAlerts";
import { AlertList } from "./AlertList";

/** The top bar's bell: unread driver and fuel alerts, for staff who may see them. */
export function MonitorAlertBell() {
  const { enabled, alerts, unread, isUnread, markSeen, markAllSeen } = useMonitorAlerts();
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false); };
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("mousedown", onDown); document.removeEventListener("keydown", onKey); };
  }, [open]);

  if (!enabled) return null;

  const latest = alerts.slice(0, 8);
  const openAlert = (a: MonitorAlert) => {
    markSeen([a.id]);
    setOpen(false);
    navigate(alertLink(a));
  };

  return (
    <div className="relative" ref={box}>
      <button onClick={() => setOpen((o) => !o)} aria-haspopup="dialog" aria-expanded={open}
        aria-label={unread ? `Driver and fuel alerts, ${unread} unread` : "Driver and fuel alerts"}
        title="Driver and fuel alerts"
        className="relative w-[30px] h-[30px] rounded-full bg-white/10 hover:bg-white/20 border-none cursor-pointer text-white grid place-items-center">
        <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
          <path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" />
          <path d="M13.7 21a2 2 0 0 1-3.4 0" />
        </svg>
        {unread > 0 && (
          <span className="absolute -top-1 -right-1 min-w-[16px] h-4 px-1 rounded-full bg-[#E53935] text-white text-[10px] font-black grid place-items-center">
            {unread > 99 ? "99+" : unread}
          </span>
        )}
      </button>

      {open && (
        <div role="dialog" aria-label="Driver and fuel alerts"
          className="absolute right-0 top-[38px] w-[380px] max-w-[90vw] bg-white text-[#111B21] rounded-xl border border-[#E9EDEF] shadow-xl overflow-hidden z-[200]">
          <div className="px-3 py-2.5 border-b border-[#E9EDEF] flex items-center gap-2">
            <div className="font-black text-[13px]">Driver &amp; fuel alerts</div>
            {unread > 0 && (
              <button onClick={markAllSeen}
                className="ml-auto h-7 px-2.5 rounded-lg border border-[#E9EDEF] bg-white text-[11px] font-extrabold cursor-pointer">
                Mark all read
              </button>
            )}
          </div>
          {latest.length === 0 ? (
            <div className="px-3 py-5 text-[12px] text-[#667781] text-center">No alerts in the last 30 days.</div>
          ) : (
            <div className="max-h-[420px] overflow-y-auto">
              <AlertList alerts={latest} isUnread={isUnread} onOpen={openAlert} compact />
            </div>
          )}
          <button onClick={() => { setOpen(false); navigate(`${MONITOR_ROUTE}?tab=alerts`); }}
            className="w-full h-9 border-0 border-t border-[#E9EDEF] bg-[#F8FAFC] hover:bg-[#F0F2F5] text-[12px] font-extrabold text-[#075E54] cursor-pointer">
            See all alerts
          </button>
        </div>
      )}
    </div>
  );
}
