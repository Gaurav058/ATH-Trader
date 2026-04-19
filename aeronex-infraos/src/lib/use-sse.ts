"use client";

import { useEffect, useRef, useState } from "react";
import { API_URL } from "./api-client";

export type SSEStatus = "connecting" | "open" | "closed" | "error";

/**
 * useSSE — subscribe to a server-sent-events endpoint on the API origin.
 *
 * Opens an EventSource (withCredentials so the NextAuth cookie rides along),
 * listens for one named event and keeps the latest parsed payload in state.
 * Auto-reconnects with capped exponential backoff on error.
 *
 *   const { data, status } = useSSE<Quote[]>("/api/quotes/stream?hz=2", "quote");
 */
export function useSSE<T = unknown>(path: string, eventName = "message"): {
  data: T | null;
  status: SSEStatus;
  lastEventAt: number | null;
} {
  const [data, setData] = useState<T | null>(null);
  const [status, setStatus] = useState<SSEStatus>("connecting");
  const [lastEventAt, setLastEventAt] = useState<number | null>(null);
  const retryRef = useRef(0);

  useEffect(() => {
    if (!path) return;
    let es: EventSource | null = null;
    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
    let cancelled = false;

    const url = path.startsWith("http") ? path : `${API_URL}${path.startsWith("/") ? path : `/${path}`}`;

    const connect = () => {
      if (cancelled) return;
      setStatus("connecting");
      es = new EventSource(url, { withCredentials: true });

      es.onopen = () => {
        retryRef.current = 0;
        setStatus("open");
      };

      const handler = (ev: MessageEvent) => {
        try {
          const parsed = JSON.parse(ev.data) as T;
          setData(parsed);
          setLastEventAt(Date.now());
        } catch {
          /* ignore malformed frame */
        }
      };
      es.addEventListener(eventName, handler as EventListener);

      es.onerror = () => {
        setStatus("error");
        try { es?.close(); } catch {}
        if (cancelled) return;
        const delay = Math.min(15000, 1000 * Math.pow(2, retryRef.current));
        retryRef.current += 1;
        reconnectTimer = setTimeout(connect, delay);
      };
    };

    connect();

    return () => {
      cancelled = true;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      try { es?.close(); } catch {}
      setStatus("closed");
    };
  }, [path, eventName]);

  return { data, status, lastEventAt };
}
