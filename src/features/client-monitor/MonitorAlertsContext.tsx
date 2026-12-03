/**
 * MonitorAlertsContext — the driver and fuel alerts staff are told about:
 * fuel refills (flagged or not), confirmed fuel losses, voided refills, and
 * driver permits expiring or expired, across every client.
 *
 * Polls GET /staff/monitor/alerts every minute for staff with
 * drivers.monitor or fuel.monitor (the API sends each only its own kinds).
 * Which alerts this person has seen is kept in this browser (localStorage,
 * per login); the top-bar bell counts the rest. Optionally, new alerts also
 * show as desktop notifications while the CMS is open.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useAuth } from "../../auth/AuthContext";
import { usePermissions } from "../../auth/PermissionsContext";
import { getMonitorAlerts, MONITOR_PERMISSIONS } from "../../api/services/monitor.service";
import type { MonitorAlert } from "../../api/types/monitor.types";
import { alertTitle } from "./format";
import { MonitorAlertsCtx, type MonitorAlertsValue } from "./useMonitorAlerts";

const POLL_MS = 60_000;
/** Each poll looks back this far before the last answer, so a refill saved
 *  while the previous poll ran is not missed (alerts are merged by id). */
const OVERLAP_MS = 5 * 60_000;
const KEEP = 300;
const SEEN_MAX = 2000;

/** "2026-12-03T11:10:18" (EAT, no offset) minus ms, in the same form. */
function earlier(eat: string, ms: number): string {
  const t = Date.parse(eat + "Z") - ms;   // read as UTC only to do the sum
  return new Date(t).toISOString().slice(0, 19);
}

function readSet(key: string): Set<string> {
  try {
    const raw = localStorage.getItem(key);
    return new Set(raw ? (JSON.parse(raw) as string[]) : []);
  } catch {
    return new Set();
  }
}

function writeSet(key: string, set: Set<string>) {
  try {
    localStorage.setItem(key, JSON.stringify([...set].slice(-SEEN_MAX)));
  } catch {
    /* storage full or blocked: unread counts reset next visit */
  }
}

function desktopSupported(): boolean {
  return typeof window !== "undefined" && "Notification" in window;
}

export function MonitorAlertsProvider({ children }: { children: React.ReactNode }) {
  const { state } = useAuth();
  const { hasAnyPermission, loading: permsLoading } = usePermissions();
  const enabled = !permsLoading && !!state.accountUid && hasAnyPermission(MONITOR_PERMISSIONS);
  const owner = state.accountUid ?? "";
  const seenKey = `navas.monitor.seen.${owner}`;
  const desktopKey = `navas.monitor.desktop.${owner}`;

  const [alerts, setAlerts] = useState<MonitorAlert[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [seen, setSeen] = useState<Set<string>>(() => new Set());
  const [desktopOn, setDesktopOn] = useState(false);
  const [tick, setTick] = useState(0);
  const lastNow = useRef<string | null>(null);

  // A new login starts from its own seen list and preferences.
  useEffect(() => {
    setSeen(readSet(seenKey));
    setDesktopOn(localStorage.getItem(desktopKey) === "1");
    setAlerts([]);
    lastNow.current = null;
  }, [seenKey, desktopKey]);

  const notify = useCallback((fresh: MonitorAlert[]) => {
    if (!desktopOn || !desktopSupported() || Notification.permission !== "granted" || fresh.length === 0) return;
    try {
      if (fresh.length > 3) {
        new Notification(`${fresh.length} new driver and fuel alerts`, {
          body: fresh.slice(0, 3).map((a) => `${alertTitle(a)} — ${a.client_name}`).join("\n"),
          tag: "navas-monitor",
        });
      } else {
        for (const a of fresh) {
          new Notification(`${alertTitle(a)} — ${a.client_name}`, {
            body: [a.driver_name, a.vehicle_name, a.detail].filter(Boolean).join(" · "),
            tag: a.id,
          });
        }
      }
    } catch {
      /* some browsers only allow notifications from a service worker */
    }
  }, [desktopOn]);

  useEffect(() => {
    if (!enabled) return;
    let live = true;
    const load = async () => {
      const first = lastNow.current === null;
      if (first) setLoading(true);
      try {
        const since = lastNow.current ? earlier(lastNow.current, OVERLAP_MS) : undefined;
        const res = await getMonitorAlerts(since);
        if (!live || !res.data) return;
        const incoming = res.data.alerts;
        lastNow.current = res.data.now;
        setError(null);
        setAlerts((prev) => {
          const known = new Set(prev.map((a) => a.id));
          const fresh = incoming.filter((a) => !known.has(a.id));
          if (!first) notify(fresh);
          const merged = new Map(prev.map((a) => [a.id, a]));
          for (const a of incoming) merged.set(a.id, a);
          return [...merged.values()].sort((a, b) => (a.at < b.at ? 1 : -1)).slice(0, KEEP);
        });
      } catch (err) {
        const e = err as { apiMessage?: string; message?: string } | null;
        if (live) setError(e?.apiMessage ?? e?.message ?? "Couldn't load the alerts.");
      } finally {
        if (live) setLoading(false);
      }
    };
    load();
    const timer = window.setInterval(load, POLL_MS);
    return () => { live = false; window.clearInterval(timer); };
  }, [enabled, notify, tick, seenKey]);

  const markSeen = useCallback((ids: string[]) => {
    setSeen((prev) => {
      if (ids.every((id) => prev.has(id))) return prev;
      const next = new Set(prev);
      ids.forEach((id) => next.add(id));
      writeSet(seenKey, next);
      return next;
    });
  }, [seenKey]);

  const markAllSeen = useCallback(() => markSeen(alerts.map((a) => a.id)), [alerts, markSeen]);

  const setDesktop = useCallback((on: boolean) => {
    if (!on) {
      setDesktopOn(false);
      localStorage.setItem(desktopKey, "0");
      return;
    }
    if (!desktopSupported()) return;
    const turnOn = () => { setDesktopOn(true); localStorage.setItem(desktopKey, "1"); };
    if (Notification.permission === "granted") turnOn();
    else if (Notification.permission !== "denied") {
      // Re-render either way, so the toggle shows "blocked" after a refusal.
      Notification.requestPermission().then((p) => { if (p === "granted") turnOn(); else setTick((t) => t + 1); });
    }
  }, [desktopKey]);

  const desktop: MonitorAlertsValue["desktop"] = !desktopSupported()
    ? "unsupported"
    : Notification.permission === "denied"
      ? "blocked"
      : desktopOn && Notification.permission === "granted" ? "on" : "off";

  const value = useMemo<MonitorAlertsValue>(() => ({
    enabled,
    alerts,
    loading,
    error,
    unread: alerts.filter((a) => !seen.has(a.id)).length,
    isUnread: (id: string) => !seen.has(id),
    markSeen,
    markAllSeen,
    refresh: () => setTick((t) => t + 1),
    desktop,
    setDesktop,
  }), [enabled, alerts, loading, error, seen, markSeen, markAllSeen, desktop, setDesktop]);

  return <MonitorAlertsCtx.Provider value={value}>{children}</MonitorAlertsCtx.Provider>;
}
