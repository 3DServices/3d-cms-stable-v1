import type { MonitorAlert } from "../../api/types/monitor.types";

export const MONITOR_ROUTE = "/client-monitor";

/** Where an alert leads: its client, on the drivers or the fuel tab. */
export function alertLink(a: MonitorAlert): string {
  const tab = a.kind.startsWith("permit") ? "drivers" : "fuel";
  return `${MONITOR_ROUTE}?client=${encodeURIComponent(a.client_uid)}&tab=${tab}`;
}
