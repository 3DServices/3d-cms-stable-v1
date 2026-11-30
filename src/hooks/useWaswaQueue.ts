/**
 * useWaswaQueue — the Waswa review queue for badges and the triage blade.
 *
 * Reads GET /assistant/console/queue (the oldest `limit` items) and
 * /assistant/console/summary (the true total), and returns the cards in the shape
 * WaswaTriagePanel already renders (AiQueueItem). Refreshes every
 * `intervalMs` (default 60s) while the tab is visible, and once on coming back
 * to it. A poll is skipped while the previous one is still running.
 *
 * A 403 is not an error here: it means this person does not hold
 * waswa.review, so `allowed` is false, polling stops and the panel shows
 * nothing to do. Any other failure is in `error`.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { getWaswaQueue, getWaswaSummary } from "../api/services/waswa.service";
import type { WaswaQueueItem } from "../api/types";

export interface WaswaQueueState {
  items:   WaswaQueueItem[];
  count:   number;
  allowed: boolean;
  loading: boolean;
  error:   string | null;
  refresh: () => void;
}

export function useWaswaQueue(limit = 8, intervalMs = 60_000): WaswaQueueState {
  const [items,   setItems]   = useState<WaswaQueueItem[]>([]);
  const [count,   setCount]   = useState(0);
  const [allowed, setAllowed] = useState(true);
  const [loading, setLoading] = useState(true);
  const [error,   setError]   = useState<string | null>(null);

  const inFlight = useRef(false);

  const refresh = useCallback(() => {
    if (inFlight.current) return;
    inFlight.current = true;
    setLoading(true);
    Promise.all([getWaswaQueue(undefined, limit), getWaswaSummary()])
      .then(([queue, summary]) => {
        setItems(queue.data.items);
        setCount(summary.data.queue_total);
        setAllowed(true);
        setError(null);
      })
      .catch((err: { status?: number; message?: string }) => {
        if (err?.status === 403) {
          setAllowed(false);
          setItems([]);
          setCount(0);
          setError(null);
        } else {
          setError(err?.message ?? "Could not load the Waswa queue");
        }
      })
      .finally(() => {
        inFlight.current = false;
        setLoading(false);
      });
  }, [limit]);

  // Polling stops for good once the server says this person has no access.
  useEffect(() => {
    if (!allowed) return;
    const poll = () => { if (!document.hidden) refresh(); };
    poll();
    if (!intervalMs) return;
    const timer = window.setInterval(poll, intervalMs);
    document.addEventListener("visibilitychange", poll);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", poll);
    };
  }, [refresh, intervalMs, allowed]);

  return { items, count, allowed, loading, error, refresh };
}
