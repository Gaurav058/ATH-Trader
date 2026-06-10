/**
 * AeroNex Mobile — Quote Stream Manager
 *
 * Subscribes to /api/quotes/stream via SSE and dispatches updates to React
 * Query cache. Each subscribed symbol contributes a count; when the count
 * drops to zero we stop the stream.
 *
 * Mirrors the rate-limit awareness of the web client (Fix 5a from
 * 2026-06-04 dropped quote polling from 5s -> 30s to fit Twelve Data's
 * 8 req/min basic tier).
 *
 * Behavior:
 *   - Single shared EventSource per app instance.
 *   - Auto-reconnect with exponential backoff (1s, 2s, 4s, 8s, 16s, cap 30s).
 *   - Listens to AppState; pauses stream when app goes background, resumes
 *     when foregrounded.
 *   - Quotes pushed into React Query cache key ["quote", symbol].
 */
import EventSource from "react-native-sse";
import { QueryClient } from "@tanstack/react-query";
import { AppState } from "react-native";
import * as SecureStore from "expo-secure-store";
import type { Quote } from "./api-types";

const API_URL = process.env.EXPO_PUBLIC_API_URL ?? "https://api.aeronexsoftsolutions.com";

const HZ_DEFAULT = 0.2;            // 1 tick / 5s — same as web feed pill
const RECONNECT_BACKOFF_MS = [1000, 2000, 4000, 8000, 16000, 30000];

type Listener = (q: Quote) => void;

class QuoteStream {
  private symbolCounts = new Map<string, number>();
  private es: EventSource | null = null;
  private reconnectIndex = 0;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private queryClient: QueryClient | null = null;
  private appStateSub: { remove: () => void } | null = null;
  private isForeground = true;
  private listeners = new Set<Listener>();

  attachQueryClient(qc: QueryClient) {
    this.queryClient = qc;
    if (!this.appStateSub) {
      this.appStateSub = AppState.addEventListener("change", (next) => {
        this.isForeground = next === "active";
        if (this.isForeground) this.reconnectIfSubscribed();
        else this.disconnect();
      });
    }
  }

  subscribe(symbol: string): () => void {
    const next = (this.symbolCounts.get(symbol) ?? 0) + 1;
    this.symbolCounts.set(symbol, next);
    if (next === 1) this.reconnectIfSubscribed();
    return () => this.unsubscribe(symbol);
  }

  addListener(l: Listener): () => void {
    this.listeners.add(l);
    return () => this.listeners.delete(l);
  }

  private unsubscribe(symbol: string) {
    const next = (this.symbolCounts.get(symbol) ?? 1) - 1;
    if (next <= 0) {
      this.symbolCounts.delete(symbol);
    } else {
      this.symbolCounts.set(symbol, next);
    }
    if (this.symbolCounts.size === 0) this.disconnect();
    else this.reconnectIfSubscribed();
  }

  private async reconnectIfSubscribed() {
    if (!this.isForeground || this.symbolCounts.size === 0) return;
    this.disconnect();
    const symbols = Array.from(this.symbolCounts.keys()).join(",");
    const token = await SecureStore.getItemAsync("aeronex.session.token");
    if (!token) {
      // Can't open authenticated stream without a token. Will retry when
      // session changes.
      return;
    }
    const url = `${API_URL}/api/quotes/stream?symbols=${encodeURIComponent(symbols)}&hz=${HZ_DEFAULT}`;
    this.es = new EventSource(url, {
      headers: { Authorization: `Bearer ${token}` },
    });
    this.es.addEventListener("message", (event) => {
      try {
        const row = JSON.parse((event as { data: string }).data) as Quote;
        this.dispatch(row);
        this.reconnectIndex = 0;   // success resets backoff
      } catch {
        // bad payload — ignore
      }
    });
    this.es.addEventListener("error", () => this.scheduleReconnect());
  }

  private dispatch(q: Quote) {
    if (this.queryClient) {
      // IMPORTANT: write to a DEDICATED key, not the one `useQuote(symbol)`
      // uses. `useQuote` writes a `Quote[]` shape (the /api/quotes endpoint
      // returns an array even with `single=1`). Sharing the cache key with
      // an SSE-dispatched single `Quote` object caused readers in trade.tsx
      // to find `undefined` on `.bid`/`.ask` whenever a ticket screen had
      // populated the array first — visibly blanking out the row.
      // Single-source-of-truth for SSE ticks lives under `["quote-stream", s]`.
      this.queryClient.setQueryData(["quote-stream", q.symbol], q);
    }
    this.listeners.forEach((l) => {
      try { l(q); } catch { /* ignore listener errors */ }
    });
  }

  private scheduleReconnect() {
    this.disconnect();
    if (this.symbolCounts.size === 0 || !this.isForeground) return;
    const ms = RECONNECT_BACKOFF_MS[Math.min(this.reconnectIndex, RECONNECT_BACKOFF_MS.length - 1)] ?? 30000;
    this.reconnectIndex++;
    this.reconnectTimer = setTimeout(() => this.reconnectIfSubscribed(), ms);
  }

  private disconnect() {
    if (this.es) {
      try { this.es.close(); } catch { /* ignore */ }
      this.es = null;
    }
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }
}

export const quoteStream = new QuoteStream();
