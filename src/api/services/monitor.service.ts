/**
 * monitor.service.ts — staff monitoring of clients' drivers and fuel refills.
 * Read-only; clients are not told when staff look (the API audits the view
 * for the CMS only).
 *
 * Endpoints (navas-core-apis endpoints/staff_monitor.py):
 *   GET /staff/monitor/overview?days=                         drivers.monitor or fuel.monitor
 *   GET /staff/monitor/alerts?since=&limit=                   drivers.monitor or fuel.monitor
 *   GET /staff/monitor/clients/{uid}/drivers                  drivers.monitor
 *   GET /staff/monitor/clients/{uid}/drivers/{driver}/photo   drivers.monitor
 *   GET /staff/monitor/clients/{uid}/scorecards               drivers.monitor
 *   GET /staff/monitor/clients/{uid}/fuel/issues              fuel.monitor
 *   GET /staff/monitor/clients/{uid}/fuel/summary             fuel.monitor
 *   GET /staff/monitor/clients/{uid}/fuel/issues/{id}/receipt fuel.monitor
 */

import { get, getBlob } from "../client";
import { ENDPOINTS } from "../endpoints";
import type { ApiResponse, RequestOptions } from "../types";
import type {
  MonitorAlerts,
  MonitorDrivers,
  MonitorFuelFilters,
  MonitorFuelIssues,
  MonitorFuelSummary,
  MonitorOverview,
  MonitorScorecards,
} from "../types/monitor.types";

export const MONITOR_PERMISSIONS = ["drivers.monitor", "fuel.monitor"];

const client = (clientUid: string) =>
  `${ENDPOINTS.MONITOR.CLIENT}/${encodeURIComponent(clientUid)}`;

/** Only the filters that are set. */
function params(values: Record<string, string | number | undefined>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(values)) {
    if (v !== undefined && v !== "") out[k] = String(v);
  }
  return out;
}

export function getMonitorOverview(days = 30, opts?: RequestOptions): Promise<ApiResponse<MonitorOverview>> {
  return get<MonitorOverview>(ENDPOINTS.MONITOR.OVERVIEW, { ...opts, params: params({ days }) });
}

/** Alerts newest first; `since` is a previous answer's `now`. */
export function getMonitorAlerts(
  since?: string,
  limit?: number,
  opts?: RequestOptions,
): Promise<ApiResponse<MonitorAlerts>> {
  return get<MonitorAlerts>(ENDPOINTS.MONITOR.ALERTS, { ...opts, params: params({ since, limit }) });
}

export function getClientDrivers(clientUid: string, opts?: RequestOptions): Promise<ApiResponse<MonitorDrivers>> {
  return get<MonitorDrivers>(`${client(clientUid)}/drivers`, opts);
}

export function getClientScorecards(clientUid: string, opts?: RequestOptions): Promise<ApiResponse<MonitorScorecards>> {
  return get<MonitorScorecards>(`${client(clientUid)}/scorecards`, opts);
}

export function getClientFuelIssues(
  clientUid: string,
  filters: MonitorFuelFilters = {},
  opts?: RequestOptions,
): Promise<ApiResponse<MonitorFuelIssues>> {
  return get<MonitorFuelIssues>(`${client(clientUid)}/fuel/issues`, {
    ...opts,
    params: params({ ...filters }),
  });
}

export function getClientFuelSummary(
  clientUid: string,
  from?: string,
  to?: string,
  opts?: RequestOptions,
): Promise<ApiResponse<MonitorFuelSummary>> {
  return get<MonitorFuelSummary>(`${client(clientUid)}/fuel/summary`, { ...opts, params: params({ from, to }) });
}

export function getDriverPhoto(clientUid: string, driverUid: string): Promise<Blob | null> {
  return getBlob(`${client(clientUid)}/drivers/${encodeURIComponent(driverUid)}/photo`);
}

export function getFuelReceipt(clientUid: string, issueUid: string): Promise<Blob | null> {
  return getBlob(`${client(clientUid)}/fuel/issues/${encodeURIComponent(issueUid)}/receipt`);
}
