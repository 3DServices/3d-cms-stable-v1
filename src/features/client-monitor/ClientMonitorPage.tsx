/**
 * ClientMonitorPage — Driver & Fuel Monitor: 3D Services staff watch every
 * client's drivers and fuel refills.
 *
 *   Clients  every client at a glance (drivers, permits, refills, losses),
 *            worst first; open one for its Drivers or Fuel.
 *   Alerts   refills, fuel losses, voided refills and permits, across all
 *            clients (also in the top bar's bell).
 *
 * Read-only: staff see everything the client recorded but change nothing.
 * Clients are not told; the API audits each view for the CMS only.
 * The client and tab are in the URL (?client=&tab=), so an alert can link
 * straight to them.
 */
import { useCallback, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { usePermissions } from "../../auth/PermissionsContext";
import type { MonitorAlert } from "../../api/types/monitor.types";
import { useMonitorAlerts } from "./useMonitorAlerts";
import { alertLink } from "./links";
import { AlertsTab } from "./components/AlertsTab";
import { ClientDriversTab } from "./components/ClientDriversTab";
import { ClientFuelTab } from "./components/ClientFuelTab";
import { OverviewTable } from "./components/OverviewTable";

type Tab = "clients" | "alerts" | "drivers" | "fuel";

export function ClientMonitorPage() {
  const [params, setParams] = useSearchParams();
  const { hasPermission } = usePermissions();
  const { unread, markSeen, refresh: refreshAlerts } = useMonitorAlerts();
  const canDrivers = hasPermission("drivers.monitor");
  const canFuel = hasPermission("fuel.monitor");

  const clientUid = params.get("client");
  const asked = params.get("tab") as Tab | null;
  const tab: Tab = clientUid
    ? (asked === "fuel" && canFuel) || !canDrivers ? "fuel" : "drivers"
    : asked === "alerts" ? "alerts" : "clients";

  const [search, setSearch] = useState("");
  const [reload, setReload] = useState(0);
  // The open client's name, as the open tab's list reports it.
  const [named, setNamed] = useState<{ uid: string; name: string } | null>(null);
  const clientName = named && named.uid === clientUid ? named.name : null;
  const onClientName = useCallback((uid: string, name: string) => setNamed({ uid, name }), []);

  const go = (next: Record<string, string>) => setParams(next);
  const openClient = (uid: string, t: "drivers" | "fuel") => go({ client: uid, tab: t });
  const openAlert = (a: MonitorAlert) => {
    markSeen([a.id]);
    const url = new URL(alertLink(a), window.location.origin);
    setParams(url.searchParams);
  };
  const refresh = () => { setReload((r) => r + 1); refreshAlerts(); };

  const tabButton = (key: Tab, label: string, onClick: () => void) => (
    <button key={key} onClick={onClick}
      className={`h-8 px-3 rounded-lg text-[12px] font-extrabold border-none cursor-pointer ${
        tab === key ? "bg-[#128C7E] text-white" : "bg-[#F0F2F5] text-[#111B21] hover:bg-[#E9EDEF]"}`}>
      {label}
    </button>
  );

  return (
    <div className="flex flex-1 min-h-0 min-w-0 overflow-hidden">
      <main className="flex-1 min-w-0 overflow-y-auto overflow-x-hidden">
        <div className="flex flex-col gap-3 p-3">
          <div className="bg-white border border-[#E9EDEF] rounded-xl px-4 py-3">
            <div className="text-[11px] text-[#667781] mb-0.5">Clients &#9656; Drivers &amp; fuel</div>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <div className="font-black text-[16px] text-[#111B21]">Driver &amp; Fuel Monitor</div>
                <div className="text-[11px] text-[#667781] mt-0.5">
                  Every client's drivers and fuel refills. View only; clients are not notified when you look.
                </div>
              </div>
              <div className="flex items-center gap-2">
                <input value={search} onChange={(e) => setSearch(e.target.value)}
                  placeholder={clientUid ? "Search is per tab below" : "Search clients, drivers, vehicles"}
                  disabled={!!clientUid}
                  className="h-8 w-[240px] rounded-lg border border-[#E9EDEF] px-3 text-[12px] outline-none disabled:bg-[#F8FAFC]" />
                <button onClick={refresh}
                  className="h-8 px-3 rounded-lg border border-[#E9EDEF] bg-white text-[12px] font-extrabold text-[#111B21] cursor-pointer">
                  Refresh
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 mt-3">
              {clientUid ? (
                <>
                  <button onClick={() => go({})}
                    className="h-8 px-3 rounded-lg border border-[#E9EDEF] bg-white text-[12px] font-extrabold text-[#075E54] cursor-pointer">
                    &larr; All clients
                  </button>
                  <span className="font-black text-[14px] text-[#111B21] mx-1">{clientName ?? "Loading..."}</span>
                  {canDrivers && tabButton("drivers", "Drivers", () => go({ client: clientUid, tab: "drivers" }))}
                  {canFuel && tabButton("fuel", "Fuel refills", () => go({ client: clientUid, tab: "fuel" }))}
                </>
              ) : (
                <>
                  {tabButton("clients", "Clients", () => go({}))}
                  {tabButton("alerts", unread ? `Alerts (${unread} unread)` : "Alerts", () => go({ tab: "alerts" }))}
                </>
              )}
            </div>
          </div>

          {tab === "clients" && (
            <OverviewTable search={search} reloadSignal={reload} canDrivers={canDrivers} canFuel={canFuel} onOpen={openClient} />
          )}
          {tab === "alerts" && <AlertsTab search={search} onOpen={openAlert} />}
          {tab === "drivers" && clientUid && (
            <ClientDriversTab key={clientUid} clientUid={clientUid} reloadSignal={reload} onClientName={onClientName} />
          )}
          {tab === "fuel" && clientUid && (
            <ClientFuelTab key={clientUid} clientUid={clientUid} reloadSignal={reload} onClientName={onClientName} />
          )}
        </div>
      </main>
    </div>
  );
}
