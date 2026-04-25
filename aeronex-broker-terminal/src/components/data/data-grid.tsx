"use client";
import * as React from "react";
import { cn } from "@/lib/cn";

export type Column<T> = {
  key: keyof T | string;
  header: string;
  align?: "left" | "right" | "center";
  width?: string;
  render?: (row: T) => React.ReactNode;
};

// eslint-disable-next-line @typescript-eslint/no-empty-object-type
export function DataGrid<T extends {}>({
  rows,
  columns,
  onRowClick,
  onRowDoubleClick,
  emptyLabel = "No data",
}: {
  rows: T[];
  columns: Column<T>[];
  onRowClick?: (row: T) => void;
  onRowDoubleClick?: (row: T) => void;
  emptyLabel?: string;
}) {
  const [selected, setSelected] = React.useState<string | number | null>(null);
  return (
    <div className="overflow-auto rounded border border-line bg-ink-800 shadow-panel panel-glow">
      <table className="w-full border-separate border-spacing-0 text-xs">
        <thead className="sticky top-0 z-10 bg-ink-700">
          <tr>
            {columns.map((c) => (
              <th
                key={String(c.key)}
                style={{ width: c.width }}
                className={cn(
                  "whitespace-nowrap border-b border-line px-3 py-1.5 text-left text-[9px] font-semibold uppercase tracking-widest text-muted",
                  c.align === "right" && "text-right",
                  c.align === "center" && "text-center"
                )}
              >
                {c.header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 && (
            <tr>
              <td colSpan={columns.length} className="px-3 py-6 text-center text-fgdim">
                {emptyLabel}
              </td>
            </tr>
          )}
          {rows.map((row, i) => {
            const rid = ((row as Record<string, unknown>).id ?? i) as string | number;
            return (
              <tr
                key={rid}
                onClick={() => {
                  setSelected(rid);
                  onRowClick?.(row);
                }}
                onDoubleClick={() => onRowDoubleClick?.(row)}
                className={cn(
                  "group cursor-pointer border-b border-line/60 transition-colors",
                  selected === rid ? "bg-brand-500/10" : "hover:bg-ink-700/60"
                )}
              >
                {columns.map((c) => (
                  <td
                    key={String(c.key)}
                    className={cn(
                      "mono-tab whitespace-nowrap border-b border-line/40 px-3 py-1.5 text-fg-1",
                      c.align === "right" && "text-right",
                      c.align === "center" && "text-center"
                    )}
                  >
                    {c.render ? c.render(row) : String((row as Record<string, unknown>)[c.key as string] ?? "")}
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
