"use client";
import * as React from "react";
import type { Candle, ChartAnnotation, ChartPoint } from "@/types";

type Props = {
  candles: Candle[];
  markers?: { price: number; kind: "SL" | "TP" | "ENTRY" | "ALERT"; label?: string }[];
  height?: number;
  mode?: "candles" | "line" | "bar";
  showSma?: boolean;
  annotations?: ChartAnnotation[];
  draftAnnotation?: ChartAnnotation | null;
  crosshair?: boolean;
  activePoint?: ChartPoint | null;
  onPointSelect?: (point: ChartPoint) => void;
  onPointHover?: (point: ChartPoint | null) => void;
};

export function CandlestickChart({
  candles,
  markers = [],
  height = 420,
  mode = "candles",
  showSma = false,
  annotations = [],
  draftAnnotation = null,
  crosshair = false,
  activePoint = null,
  onPointSelect,
  onPointHover,
}: Props) {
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

  const annotationPrices = [...annotations, ...(draftAnnotation ? [draftAnnotation] : [])].flatMap((annotation) => {
    const prices = [annotation.start.price];
    if (annotation.end?.price != null) prices.push(annotation.end.price);
    return prices;
  });
  const highs = candles.map((c) => c.h);
  const lows = candles.map((c) => c.l);
  const max = Math.max(...highs, ...markers.map((m) => m.price), ...annotationPrices);
  const min = Math.min(...lows, ...markers.map((m) => m.price), ...annotationPrices);
  const range = max - min || 1;
  const yOf = (p: number) => padT + (1 - (p - min) / range) * innerH;
  const step = innerW / candles.length;
  const cw = Math.max(2, step * 0.65);
  const xOf = (index: number) => padL + index * step + step / 2;

  const toChartPoint = React.useCallback((clientX: number, clientY: number): ChartPoint => {
    const rect = ref.current?.getBoundingClientRect();
    if (!rect) return { index: 0, price: candles[candles.length - 1]?.c ?? 0 };
    const rawX = Math.min(Math.max(clientX - rect.left - padL, 0), innerW);
    const rawY = Math.min(Math.max(clientY - rect.top - padT, 0), innerH);
    const index = Math.min(candles.length - 1, Math.max(0, Math.round(rawX / step)));
    const price = max - (rawY / innerH) * range;
    return { index, price: Number(price.toFixed(5)) };
  }, [candles, innerH, innerW, max, range, step]);

  const activeCrosshairPoint = activePoint && candles[activePoint.index] ? activePoint : null;

  const ticks = Array.from({ length: 5 }, (_, i) => min + (range * i) / 4);
  const linePath = candles
    .map((c, i) => {
      const x = xOf(i);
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
      const x = xOf(i);
      const y = yOf(avg);
      return `${i === smaPeriod - 1 ? "M" : "L"}${x} ${y}`;
    })
    .filter(Boolean)
    .join(" ");

  function renderAnnotation(annotation: ChartAnnotation, preview = false) {
    const end = annotation.end ?? annotation.start;
    const x1 = xOf(annotation.start.index);
    const y1 = yOf(annotation.start.price);
    const x2 = xOf(end.index);
    const y2 = yOf(end.price);
    const stroke = preview ? "#5aa2ff" : "#7eaefb";
    const opacity = preview ? 0.75 : 0.95;

    if (annotation.kind === "hline") {
      return <line key={annotation.id} x1={padL} x2={padL + innerW} y1={y1} y2={y1} stroke="#f5a524" strokeDasharray="6 4" strokeWidth={1.2} opacity={opacity} />;
    }
    if (annotation.kind === "trendline") {
      return <line key={annotation.id} x1={x1} y1={y1} x2={x2} y2={y2} stroke={stroke} strokeWidth={1.4} opacity={opacity} />;
    }
    if (annotation.kind === "rect") {
      return (
        <rect
          key={annotation.id}
          x={Math.min(x1, x2)}
          y={Math.min(y1, y2)}
          width={Math.max(2, Math.abs(x2 - x1))}
          height={Math.max(2, Math.abs(y2 - y1))}
          fill="rgba(90,162,255,0.08)"
          stroke={stroke}
          strokeWidth={1.2}
          opacity={opacity}
        />
      );
    }

    const hi = Math.max(annotation.start.price, end.price);
    const lo = Math.min(annotation.start.price, end.price);
    const levels = [0, 0.236, 0.382, 0.5, 0.618, 1];
    return (
      <g key={annotation.id} opacity={opacity}>
        {levels.map((level) => {
          const y = yOf(hi - (hi - lo) * level);
          return (
            <g key={`${annotation.id}-${level}`}>
              <line x1={Math.min(x1, x2)} x2={Math.max(x1, x2)} y1={y} y2={y} stroke={stroke} strokeWidth={1} strokeDasharray={level === 0 || level === 1 ? undefined : "3 3"} />
              <text x={Math.max(x1, x2) + 4} y={y + 3} fontSize="10" fill={stroke} fontFamily="ui-monospace">{(level * 100).toFixed(1)}%</text>
            </g>
          );
        })}
      </g>
    );
  }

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
            const x = xOf(i);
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

        {annotations.map((annotation) => renderAnnotation(annotation))}
        {draftAnnotation && renderAnnotation(draftAnnotation, true)}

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

        {(crosshair || draftAnnotation) && activeCrosshairPoint && (
          <g pointerEvents="none">
            <line x1={padL} x2={padL + innerW} y1={yOf(activeCrosshairPoint.price)} y2={yOf(activeCrosshairPoint.price)} stroke="#8fb7ff" strokeDasharray="3 3" opacity={0.8} />
            <line x1={xOf(activeCrosshairPoint.index)} x2={xOf(activeCrosshairPoint.index)} y1={padT} y2={padT + innerH} stroke="#8fb7ff" strokeDasharray="3 3" opacity={0.8} />
            <rect x={padL + innerW} y={yOf(activeCrosshairPoint.price) - 9} width={60} height={18} fill="#5aa2ff" opacity={0.9} />
            <text x={padL + innerW + 6} y={yOf(activeCrosshairPoint.price) + 4} fontSize="10" fill="#0a0e14" fontWeight="bold" fontFamily="ui-monospace">
              {activeCrosshairPoint.price.toFixed(2)}
            </text>
          </g>
        )}

        <rect
          x={padL}
          y={padT}
          width={innerW}
          height={innerH}
          fill="transparent"
          onMouseLeave={() => onPointHover?.(null)}
          onMouseMove={(e) => onPointHover?.(toChartPoint(e.clientX, e.clientY))}
          onClick={(e) => onPointSelect?.(toChartPoint(e.clientX, e.clientY))}
        />
      </svg>
    </div>
  );
}
