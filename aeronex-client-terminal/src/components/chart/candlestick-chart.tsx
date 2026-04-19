"use client";
import * as React from "react";
import type { Candle } from "@/types";

type Props = {
  candles: Candle[];
  markers?: { price: number; kind: "SL" | "TP" | "ENTRY" | "ALERT"; label?: string }[];
  height?: number;
  mode?: "candles" | "line" | "bar";
  showSma?: boolean;
};

export function CandlestickChart({ candles, markers = [], height = 420, mode = "candles", showSma = false }: Props) {
  const ref = React.useRef<HTMLDivElement>(null);
  const [w, setW] = React.useState(900);
  React.useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => setW(entries[0].contentRect.width));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const padL = 10, padR = 70, padT = 10, padB = 22;
  const innerW = Math.max(200, w - padL - padR);
  const innerH = height - padT - padB;

  const highs = candles.map((c) => c.h);
  const lows = candles.map((c) => c.l);
  const max = Math.max(...highs, ...markers.map((m) => m.price));
  const min = Math.min(...lows, ...markers.map((m) => m.price));
  const range = max - min || 1;
  const yOf = (p: number) => padT + (1 - (p - min) / range) * innerH;
  const step = innerW / candles.length;
  const cw = Math.max(2, step * 0.65);

  // Y-axis grid lines (5 ticks)
  const ticks = Array.from({ length: 5 }, (_, i) => min + (range * i) / 4);
  const linePath = candles
    .map((c, i) => {
      const x = padL + i * step + step / 2;
      const y = yOf(c.c);
      return `${i === 0 ? "M" : "L"}${x} ${y}`;
    })
    .join(" ");

  const smaPeriod = 20;
  const smaPath = candles
    .map((_, i) => {
      if (i < smaPeriod - 1) return null;
      const window = candles.slice(i - smaPeriod + 1, i + 1);
      const avg = window.reduce((sum, b) => sum + b.c, 0) / smaPeriod;
      const x = padL + i * step + step / 2;
      const y = yOf(avg);
      return `${i === smaPeriod - 1 ? "M" : "L"}${x} ${y}`;
    })
    .filter(Boolean)
    .join(" ");

  return (
    <div ref={ref} className="relative w-full">
      <svg width={w} height={height} className="bg-ink-900">
        <defs>
          <linearGradient id="bg" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor="#0a0e14" />
            <stop offset="1" stopColor="#0f1620" />
          </linearGradient>
        </defs>
        <rect x={0} y={0} width={w} height={height} fill="url(#bg)" />

        {/* horizontal grid */}
        {ticks.map((t, i) => {
          const y = yOf(t);
          return (
            <g key={i}>
              <line x1={padL} x2={padL + innerW} y1={y} y2={y} stroke="#1f2a3d" strokeDasharray="2 3" />
              <text x={padL + innerW + 6} y={y + 3} fontSize="10" fill="#6b7d99" fontFamily="ui-monospace">
                {t.toFixed(2)}
              </text>
            </g>
          );
        })}

        {/* candles / line */}
        {mode === "candles" ? (
          candles.map((c, i) => {
            const x = padL + i * step + (step - cw) / 2;
            const openY = yOf(c.o);
            const closeY = yOf(c.c);
            const highY = yOf(c.h);
            const lowY = yOf(c.l);
            const up = c.c >= c.o;
            const color = up ? "#19c37d" : "#ef4457";
            return (
              <g key={i}>
                <line x1={x + cw / 2} x2={x + cw / 2} y1={highY} y2={lowY} stroke={color} strokeWidth={1} />
                <rect
                  x={x}
                  y={Math.min(openY, closeY)}
                  width={cw}
                  height={Math.max(1, Math.abs(closeY - openY))}
                  fill={color}
                  opacity={up ? 0.9 : 0.85}
                />
              </g>
            );
          })
        ) : mode === "line" ? (
          <path d={linePath} fill="none" stroke="#5aa2ff" strokeWidth={1.5} />
        ) : (
          candles.map((c, i) => {
            const x = padL + i * step + step / 2;
            const openY = yOf(c.o);
            const closeY = yOf(c.c);
            const highY = yOf(c.h);
            const lowY = yOf(c.l);
            const up = c.c >= c.o;
            const color = up ? "#19c37d" : "#ef4457";
            return (
              <g key={i}>
                <line x1={x} x2={x} y1={highY} y2={lowY} stroke={color} strokeWidth={1} />
                <line x1={x - Math.max(2, cw * 0.5)} x2={x} y1={openY} y2={openY} stroke={color} strokeWidth={1} />
                <line x1={x} x2={x + Math.max(2, cw * 0.5)} y1={closeY} y2={closeY} stroke={color} strokeWidth={1} />
              </g>
            );
          })
        )}

        {showSma && smaPath && (
          <path d={smaPath} fill="none" stroke="#f5a524" strokeWidth={1.2} strokeDasharray="3 2" />
        )}

        {/* markers (SL/TP/Entry) */}
        {markers.map((m, i) => {
          const y = yOf(m.price);
          const color =
            m.kind === "ENTRY" ? "#5aa2ff" : m.kind === "TP" ? "#19c37d" : m.kind === "SL" ? "#ef4457" : "#f5a524";
          return (
            <g key={i}>
              <line x1={padL} x2={padL + innerW} y1={y} y2={y} stroke={color} strokeDasharray="4 4" strokeWidth={1} />
              <rect x={padL + innerW + 2} y={y - 8} width={60} height={16} fill={color} opacity={0.15} />
              <text
                x={padL + innerW + 6}
                y={y + 4}
                fontSize="10"
                fill={color}
                fontFamily="ui-monospace"
              >
                {m.kind} {m.price.toFixed(2)}
              </text>
            </g>
          );
        })}

        {/* last price tag */}
        {(() => {
          const last = candles[candles.length - 1];
          const y = yOf(last.c);
          const color = last.c >= last.o ? "#19c37d" : "#ef4457";
          return (
            <g>
              <line x1={padL} x2={padL + innerW} y1={y} y2={y} stroke={color} strokeDasharray="1 3" opacity={0.4} />
              <rect x={padL + innerW} y={y - 9} width={60} height={18} fill={color} />
              <text x={padL + innerW + 6} y={y + 4} fontSize="10" fill="#0a0e14" fontWeight="bold" fontFamily="ui-monospace">
                {last.c.toFixed(2)}
              </text>
            </g>
          );
        })()}
      </svg>
    </div>
  );
}
