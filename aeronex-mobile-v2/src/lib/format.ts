/**
 * Price + currency formatters. Keep these in sync with web
 * (aeronex-client-terminal/src/lib/format.ts).
 *
 * Mobile-specific: avoid Intl.NumberFormat for price ticks because Hermes
 * doesn't ship full ICU; format manually for hot paths.
 */

export function fmtPrice(value: number | null | undefined, digits: number): string {
  if (value == null || !Number.isFinite(value)) return "—";
  return value.toFixed(digits);
}

export function fmtMoney(value: number | null | undefined, currency: string, opts?: { sign?: boolean }): string {
  if (value == null || !Number.isFinite(value)) return "—";
  const formatted = `${currency} ${Math.abs(value).toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
  if (opts?.sign) return `${value >= 0 ? "+" : "-"}${formatted}`;
  return `${value < 0 ? "-" : ""}${formatted}`;
}

export function fmtLot(volume: number): string {
  return volume.toFixed(2);
}

export function fmtPnL(pnl: number, currency: string): string {
  return fmtMoney(pnl, currency, { sign: true });
}

export function fmtPercent(value: number, digits = 2): string {
  return `${value >= 0 ? "+" : ""}${value.toFixed(digits)}%`;
}

export function fmtTimestamp(iso: string): string {
  const d = new Date(iso);
  return d.toLocaleString();
}

export function ageMs(iso: string): number {
  return Date.now() - new Date(iso).getTime();
}
