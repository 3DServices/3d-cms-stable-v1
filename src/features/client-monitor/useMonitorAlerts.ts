/** The driver and fuel alerts store (MonitorAlertsProvider fills it). */
import { createContext, useContext } from "react";
import type { MonitorAlert } from "../../api/types/monitor.types";

export interface MonitorAlertsValue {
  /** False when this login may not see the alerts. */
  enabled: boolean;
  alerts: MonitorAlert[];
  loading: boolean;
  error: string | null;
  unread: number;
  isUnread: (id: string) => boolean;
  markSeen: (ids: string[]) => void;
  markAllSeen: () => void;
  refresh: () => void;
  desktop: "on" | "off" | "blocked" | "unsupported";
  setDesktop: (on: boolean) => void;
}

export const MonitorAlertsCtx = createContext<MonitorAlertsValue | null>(null);

export function useMonitorAlerts(): MonitorAlertsValue {
  const ctx = useContext(MonitorAlertsCtx);
  if (!ctx) throw new Error("useMonitorAlerts must be used inside MonitorAlertsProvider");
  return ctx;
}
