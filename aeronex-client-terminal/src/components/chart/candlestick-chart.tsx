"use client";
import * as React from "react";
import type { Candle, ChartAnnotation, ChartPoint } from "@/types";
import { toHeikinAshi } from "@/lib/chart/heikin-ashi";

export type ChartMode = "candles" | "line" | "bar" | "heikin" | "area";

type Props = {
  candles: Candle[];
  markers?: { price: number; kind: "SL" | "TP" | "ENTRY" | "ALERT"; label?: string }[];
  height?: number;
  timeframeLabel?: string;
  mode?: ChartMode;
  viewCommand?: { seq: number; action: "zoomIn" | "zoomOut" | "live" };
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
  timeframeLabel,
  mode = "candles",
  viewCommand,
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
  const [measuredH, setMeasuredH] = React.useState(0);
  const dragRef = React.useRef<{ x: number; endIndex: number } | null>(null);
  const [visibleCount, setVisibleCount] = React.useState(140);
  const [viewEndIndex, setViewEndIndex] = React.useState<number>(0);
  const [autoFollow, setAutoFollow] = React.useState(true);
  const [isPanning, setIsPanning] = React.useState(false);
  React.useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      setW(entries[0].contentRect.width);
      const ch = entries[0].contentRect.height;
      if (ch > 0) setMeasuredH(ch);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const svgH = measuredH > 0 ? measuredH : height;
  const padL = 10, padR = 70, padT = 10, padB = 60;
  const innerW = Math.max(200, w - padL - padR);
  const innerH = svgH - padT - padB;

  // Defensive normalization: runtime feeds may momentarily deliver empty/malformed bars.
  const safeCandles = React.useMemo(
    () => candles.filter((c) =>
      Number.isFinite(c?.o) &&
      Number.isFinite(c?.h) &&
      Number.isFinite(c?.l) &&
      Number.isFinite(c?.c)
    ),
    [candles],
  );

  React.useEffect(() => {
    if (safeCandles.length === 0) {
      setViewEndIndex(0);
      return;
    }
    setViewEndIndex((prev) => {
      if (autoFollow) return safeCandles.length - 1;
      return Math.max(0, Math.min(prev, safeCandles.length - 1));
    });
  }, [safeCandles.length, autoFollow]);

  React.useEffect(() => {
    if (!viewCommand) return;
    if (viewCommand.action === "zoomIn") {
      setVisibleCount((v) => Math.max(40, Math.round(v * 0.85)));
      return;
    }
    if (viewCommand.action === "zoomOut") {
      setVisibleCount((v) => Math.min(500, Math.round(v * 1.15)));
      return;
    }
    setAutoFollow(true);
    setViewEndIndex(Math.max(0, safeCandles.length - 1));
  }, [viewCommand, safeCandles.length]);

  // Phase 5F: Heikin Ashi derives over the FULL series, then the view is
  // sliced from the derived series. Deriving before slicing keeps the
  // recursive haOpen seed converged regardless of scroll position (the
  // seed only contaminates the first ~15-20 bars of the fetched history,
  // which sit off-screen at default zoom). Length and timestamps are
  // preserved 1:1, so every index-based interaction (pan, crosshair,
  // annotations) works unchanged.
  const renderCandles = React.useMemo(
    () => (mode === "heikin" ? toHeikinAshi(safeCandles) : safeCandles),
    [mode, safeCandles],
  );

  const visibleBars = Math.max(20, Math.min(500, visibleCount, safeCandles.length || visibleCount));
  const end = Math.max(0, Math.min(viewEndIndex, Math.max(0, safeCandles.length - 1)));
  const start = Math.max(0, end - visibleBars + 1);
  const visibleCandles = renderCandles.slice(start, end + 1);

  const annotationPrices = [...annotations, ...(draftAnnotation ? [draftAnnotation] : [])].flatMap((annotation) => {
    const prices = [annotation.start.price];
    if (annotation.end?.price != null) prices.push(annotation.end.price);
    return prices;
  });
  const highs = visibleCandles.map((c) => c.h);
  const lows = visibleCandles.map((c) => c.l);
  const max = Math.max(...highs, ...markers.map((m) => m.price), ...annotationPrices);
  const min = Math.min(...lows, ...markers.map((m) => m.price), ...annotationPrices);
  const range = max - min || 1;
  const yOf = (p: number) => padT + (1 - (p - min) / range) * innerH;
  const step = innerW / visibleCandles.length;
  const cw = Math.max(2, step * 0.65);
  const xOfLocal = (index: number) => padL + index * step + step / 2;
  const toLocal = (globalIndex: number) => globalIndex - start;
  const xOfGlobal = (globalIndex: number) => xOfLocal(Math.max(0, Math.min(visibleCandles.length - 1, toLocal(globalIndex))));
  const clamp = (value: number, minValue: number, maxValue: number) => Math.min(maxValue, Math.max(minValue, value));

  const toChartPoint = React.useCallback((clientX: number, clientY: number): ChartPoint => {
    if (visibleCandles.length === 0) return { index: 0, price: 0 };
    const rect = ref.current?.getBoundingClientRect();
    if (!rect) return { index: 0, price: visibleCandles[visibleCandles.length - 1]?.c ?? 0 };
    const rawX = Math.min(Math.max(clientX - rect.left - padL, 0), innerW);
    const rawY = Math.min(Math.max(clientY - rect.top - padT, 0), innerH);
    const localIndex = Math.min(visibleCandles.length - 1, Math.max(0, Math.round(rawX / step)));
    const price = max - (rawY / innerH) * range;
    return { index: start + localIndex, price: Number(price.toFixed(5)) };
  }, [visibleCandles, innerH, innerW, max, range, start, step]);

  const activeCrosshairPoint = activePoint && renderCandles[activePoint.index] ? activePoint : null;
  // Readout shows the values of the bars actually on screen (HA values in
  // heikin mode, raw OHLC otherwise) — matches MT5's Data Window behaviour.
  const activeCrosshairCandle = activeCrosshairPoint ? renderCandles[activeCrosshairPoint.index] : null;
  const showGuideLines = !!activeCrosshairPoint && !!activeCrosshairCandle && (crosshair || !!draftAnnotation);
  const showHoverReadout = !!activeCrosshairPoint && !!activeCrosshairCandle;

  if (visibleCandles.length === 0) {
    return (
      <div ref={ref} className="relative h-full w-full">
        <svg width={w} height={svgH} className="bg-ink-900">
          <rect x={0} y={0} width={w} height={height} fill="var(--chart-bg-bottom)" />
          <text x={w / 2} y={height / 2} textAnchor="middle" fontSize="12" fill="var(--chart-axis)" fontFamily="ui-monospace">
            Waiting for market data...
          </text>
        </svg>
      </div>
    );
  }

  const ticks = Array.from({ length: 5 }, (_, i) => min + (range * i) / 4);
  const linePath = visibleCandles
    .map((c, i) => {
      const x = xOfLocal(i);
      const y = yOf(c.c);
      return `${i === 0 ? "M" : "L"}${x} ${y}`;
    })
    .join(" ");

  const smaPeriod = 20;
  const smaPath = visibleCandles
    .map((_, i) => {
      if (i < smaPeriod - 1) return null;
      const window = visibleCandles.slice(i - smaPeriod + 1, i + 1);
      const avg = window.reduce((sum, b) => sum + b.c, 0) / smaPeriod;
      const x = xOfLocal(i);
      const y = yOf(avg);
      return `${i === smaPeriod - 1 ? "M" : "L"}${x} ${y}`;
    })
    .filter(Boolean)
    .join(" ");

  function renderAnnotation(annotation: ChartAnnotation, preview = false) {
    const end = annotation.end ?? annotation.start;
    const x1 = xOfGlobal(annotation.start.index);
    const y1 = yOf(annotation.start.price);
    const x2 = xOfGlobal(end.index);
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

  function panByBars(bars: number) {
    if (!Number.isFinite(bars) || bars === 0) return;
    setAutoFollow(false);
    setViewEndIndex((prev) => {
      const next = prev + bars;
      return Math.max(visibleBars - 1, Math.min(safeCandles.length - 1, next));
    });
  }

  function onWheel(e: React.WheelEvent<SVGRectElement>) {
    e.preventDefault();
    if (e.shiftKey) {
      const bars = Math.round(e.deltaY / 45);
      panByBars(bars);
      return;
    }
    if (e.deltaY < 0) setVisibleCount((v) => Math.max(40, Math.round(v * 0.9)));
    else setVisibleCount((v) => Math.min(500, Math.round(v * 1.1)));
  }

  function onMouseDown(e: React.MouseEvent<SVGRectElement>) {
    dragRef.current = { x: e.clientX, endIndex: viewEndIndex };
    setIsPanning(true);
  }

  function onMouseMove(e: React.MouseEvent<SVGRectElement>) {
    onPointHover?.(toChartPoint(e.clientX, e.clientY));
    if (!dragRef.current) return;
    const bars = Math.round((e.clientX - dragRef.current.x) / Math.max(1, step));
    if (bars !== 0) {
      setAutoFollow(false);
      const next = dragRef.current.endIndex - bars;
      setViewEndIndex(Math.max(visibleBars - 1, Math.min(safeCandles.length - 1, next)));
    }
  }

  function onMouseUp() {
    dragRef.current = null;
    setIsPanning(false);
  }

  const bottomTickCount = 6;
  const timeTickLocalIndexes = Array.from({ length: bottomTickCount }, (_, i) =>
    Math.min(visibleCandles.length - 1, Math.max(0, Math.round((i * (visibleCandles.length - 1)) / (bottomTickCount - 1))))
  );

  const formatTime = (t: number) => {
    const d = new Date(t);
    if (Number.isNaN(d.getTime())) return "";
    return `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  };

  const formatAxisLabel = (t: number) => {
    const d = new Date(t);
    if (Number.isNaN(d.getTime())) return { date: "", time: "" };
    return {
      date: `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}`,
      time: `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`,
    };
  };

  return (
    <div ref={ref} className="relative h-full w-full" data-testid="candlestick-chart" data-view-start={start} data-view-end={end} data-visible-bars={visibleBars} data-auto-follow={autoFollow ? "1" : "0"}>
      <svg width={w} height={svgH} className="bg-ink-900">
        <defs>
          <linearGradient id="bg" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor="var(--chart-bg-top)" />
            <stop offset="1" stopColor="var(--chart-bg-bottom)" />
          </linearGradient>
        </defs>
        <rect x={0} y={0} width={w} height={height} fill="url(#bg)" />

        {ticks.map((tick, i) => {
          const y = yOf(tick);
          return (
            <g key={i}>
              <line x1={padL} x2={padL + innerW} y1={y} y2={y} stroke="var(--chart-grid)" strokeDasharray="2 3" />
              <text x={padL + innerW + 6} y={y + 3} fontSize="10.5" fill="var(--chart-axis)" fontWeight="600" fontFamily="ui-monospace">
                {tick.toFixed(2)}
              </text>
            </g>
          );
        })}

        {mode === "candles" || mode === "heikin" ? (
          visibleCandles.map((c, i) => {
            const x = padL + i * step + (step - cw) / 2;
            const openY = yOf(c.o);
            const closeY = yOf(c.c);
            const highY = yOf(c.h);
            const lowY = yOf(c.l);
            const up = c.c >= c.o;
            const color = up ? "var(--chart-up)" : "var(--chart-down)";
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
          <path d={linePath} fill="none" stroke="var(--chart-line)" strokeWidth={1.5} />
        ) : mode === "area" ? (
          // cTrader-style area/mountain: close-price line with a soft
          // gradient fill down to the bottom of the plot area.
          <g>
            <defs>
              <linearGradient id="areaFill" x1="0" x2="0" y1="0" y2="1">
                <stop offset="0" stopColor="var(--chart-line)" stopOpacity={0.28} />
                <stop offset="1" stopColor="var(--chart-line)" stopOpacity={0.02} />
              </linearGradient>
            </defs>
            <path
              d={`${linePath} L${xOfLocal(visibleCandles.length - 1)} ${padT + innerH} L${xOfLocal(0)} ${padT + innerH} Z`}
              fill="url(#areaFill)"
              stroke="none"
            />
            <path d={linePath} fill="none" stroke="var(--chart-line)" strokeWidth={1.5} />
          </g>
        ) : (
          visibleCandles.map((c, i) => {
            const x = xOfLocal(i);
            const openY = yOf(c.o);
            const closeY = yOf(c.c);
            const highY = yOf(c.h);
            const lowY = yOf(c.l);
            const up = c.c >= c.o;
            const color = up ? "var(--chart-up)" : "var(--chart-down)";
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
            m.kind === "ENTRY" ? "var(--chart-line)" : m.kind === "TP" ? "var(--chart-up)" : m.kind === "SL" ? "var(--chart-down)" : "#f5a524";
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
          // Last-price line always reflects the RAW market close — never the
          // Heikin Ashi synthetic close. SL/TP/ENTRY markers and the trade
          // ticket quote are raw prices on this same axis; showing an HA
          // close here would misstate the tradeable price (Sara/AJJU parity
          // requirement, Phase 5F).
          const rawLast = safeCandles[end] ?? visibleCandles[visibleCandles.length - 1];
          const last = rawLast;
          const y = yOf(last.c);
          const color = last.c >= last.o ? "var(--chart-up)" : "var(--chart-down)";
          return (
            <g>
              <line x1={padL} x2={padL + innerW} y1={y} y2={y} stroke={color} strokeDasharray="1 3" opacity={0.4} />
              <rect x={padL + innerW} y={y - 9} width={60} height={18} fill={color} />
              <text x={padL + innerW + 6} y={y + 4} fontSize="10" fill="var(--chart-price-text)" fontWeight="bold" fontFamily="ui-monospace">
                {last.c.toFixed(2)}
              </text>
            </g>
          );
        })()}

        {showHoverReadout && activeCrosshairPoint && activeCrosshairCandle && (
          <g pointerEvents="none">
            {showGuideLines && (
              <>
                <line x1={padL} x2={padL + innerW} y1={yOf(activeCrosshairPoint.price)} y2={yOf(activeCrosshairPoint.price)} stroke="var(--chart-crosshair)" strokeDasharray="4 4" opacity={0.92} />
                <line x1={xOfGlobal(activeCrosshairPoint.index)} x2={xOfGlobal(activeCrosshairPoint.index)} y1={padT} y2={padT + innerH} stroke="var(--chart-crosshair)" strokeDasharray="4 4" opacity={0.92} />
              </>
            )}
            <rect x={padL + 6} y={padT + 6} width={198} height={16} rx={3} fill="var(--bg-1)" opacity={0.9} />
            <text x={padL + 10} y={padT + 17} fontSize="10" fill="var(--fg-1)" fontFamily="ui-monospace">
              O {activeCrosshairCandle.o.toFixed(5)} H {activeCrosshairCandle.h.toFixed(5)} L {activeCrosshairCandle.l.toFixed(5)} C {activeCrosshairCandle.c.toFixed(5)}
            </text>
            <rect x={padL + innerW} y={yOf(activeCrosshairPoint.price) - 9} width={60} height={18} fill="var(--chart-guide-bg)" opacity={0.96} />
            <text x={padL + innerW + 6} y={yOf(activeCrosshairPoint.price) + 4} fontSize="10" fill="var(--chart-price-text)" fontWeight="bold" fontFamily="ui-monospace">
              {activeCrosshairPoint.price.toFixed(2)}
            </text>
            <rect
              x={clamp(xOfGlobal(activeCrosshairPoint.index) - 36, padL, Math.max(padL, padL + innerW - 72))}
              y={padT + innerH + 6}
              width={72}
              height={16}
              rx={3}
              fill="var(--chart-guide-bg)"
              opacity={0.94}
            />
            <text
              x={clamp(xOfGlobal(activeCrosshairPoint.index), padL + 36, Math.max(padL + 36, padL + innerW - 36))}
              y={padT + innerH + 17}
              textAnchor="middle"
              fontSize="10"
              fill="var(--chart-guide-fg)"
              fontWeight="bold"
              fontFamily="ui-monospace"
            >
              {formatTime(activeCrosshairCandle.t)}
            </text>
          </g>
        )}

        <rect
          x={padL}
          y={padT + innerH + 1}
          width={innerW}
          height={34}
          rx={6}
          fill="var(--chart-axis-band)"
          stroke="var(--chart-axis-band-border)"
          strokeWidth={1}
          opacity={0.98}
          pointerEvents="none"
        />

        {timeTickLocalIndexes.map((localIdx, i) => {
          const candle = visibleCandles[localIdx];
          const rawX = xOfLocal(localIdx);
          const labelX = clamp(rawX, padL + 10, Math.max(padL + 10, padL + innerW - 10));
          const anchor = i === 0 ? "start" : i === timeTickLocalIndexes.length - 1 ? "end" : "middle";
          const label = formatAxisLabel(candle?.t ?? 0);
          return (
            <g key={`time-${i}`}>
              <line x1={rawX} x2={rawX} y1={padT + innerH} y2={padT + innerH + 7} stroke="var(--chart-grid)" opacity={0.9} />
              <text x={labelX} y={padT + innerH + 17} textAnchor={anchor} fontSize="10.5" fill="var(--chart-axis-strong)" fontFamily="ui-monospace" fontWeight="700">
                {label.time}
              </text>
              <text x={labelX} y={padT + innerH + 29} textAnchor={anchor} fontSize="9.5" fill="var(--chart-axis)" fontFamily="ui-monospace" fontWeight="600">
                {label.date}
              </text>
            </g>
          );
        })}

        {timeframeLabel ? (
          <g pointerEvents="none">
            <rect
              x={padL + 6}
              y={padT + innerH + 8}
              width={38}
              height={18}
              rx={4}
              fill="var(--chart-timeframe-bg)"
              stroke="var(--chart-timeframe-border)"
              strokeWidth={1}
            />
            <text
              x={padL + 25}
              y={padT + innerH + 20}
              textAnchor="middle"
              fontSize="10"
              fill="var(--chart-timeframe-fg)"
              fontFamily="ui-monospace"
              fontWeight="700"
            >
              {timeframeLabel}
            </text>
          </g>
        ) : null}

        {safeCandles.length > visibleBars && (
          <g>
            <rect x={padL} y={svgH - 8} width={innerW} height={4} rx={2} fill="var(--chart-range-track)" opacity={0.95} />
            <rect
              x={padL + (start / safeCandles.length) * innerW}
              y={svgH - 10}
              width={Math.max(24, (visibleBars / safeCandles.length) * innerW)}
              height={8}
              rx={4}
              fill="var(--chart-range-window)"
              stroke="var(--chart-range-border)"
              strokeWidth={1}
              onClick={(e) => e.stopPropagation()}
              onMouseDown={(e) => {
                e.preventDefault();
                const rect = ref.current?.getBoundingClientRect();
                if (!rect) return;
                const localX = clamp(e.clientX - rect.left - padL, 0, innerW);
                const centerIndex = Math.round((localX / innerW) * (safeCandles.length - 1));
                const nextEnd = clamp(centerIndex + Math.floor(visibleBars / 2), visibleBars - 1, safeCandles.length - 1);
                setAutoFollow(false);
                setViewEndIndex(nextEnd);
              }}
            />
          </g>
        )}

        <rect
          x={padL}
          y={padT}
          width={innerW}
          height={innerH}
          fill="transparent"
          onMouseLeave={() => {
            onPointHover?.(null);
            onMouseUp();
          }}
          onWheel={onWheel}
          onMouseDown={onMouseDown}
          onMouseUp={onMouseUp}
          onMouseMove={onMouseMove}
          onClick={(e) => onPointSelect?.(toChartPoint(e.clientX, e.clientY))}
          className={crosshair ? "cursor-crosshair" : isPanning ? "cursor-grabbing" : "cursor-grab"}
        />

      </svg>

      {!autoFollow && (
        <button
          type="button"
          onClick={() => {
            setAutoFollow(true);
            setViewEndIndex(Math.max(0, safeCandles.length - 1));
          }}
          className="absolute bottom-2 left-2 rounded border border-brand-500/40 bg-brand-500/10 px-2 py-0.5 text-2xs font-semibold text-brand-300"
        >
          Return To Live
        </button>
      )}
    </div>
  );
}
