"use client";

import { Star } from "lucide-react";

import { cn, formatINR } from "@/lib/format";

export function Stars({ rating, className }: { rating: number; className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-0.5", className)} aria-label={`${rating} out of 5`}>
      {[1, 2, 3, 4, 5].map((value) => (
        <Star
          key={value}
          className={cn(
            "h-3.5 w-3.5",
            value <= Math.round(rating)
              ? "fill-amber-400 text-amber-400"
              : "fill-slate-200 text-slate-200",
          )}
        />
      ))}
    </span>
  );
}

export function SalesBarChart({
  data,
  height = 180,
}: {
  data: { label: string; value: number; secondary?: number }[];
  height?: number;
}) {
  const max = Math.max(1, ...data.map((item) => item.value));
  return (
    <div className="w-full">
      <div className="flex items-end gap-2" style={{ height }}>
        {data.map((item) => {
          const pct = Math.max(3, (item.value / max) * 100);
          return (
            <div key={item.label} className="group flex h-full flex-1 flex-col items-center justify-end gap-2">
              <span className="text-[10px] font-semibold text-slate-400 opacity-0 transition group-hover:opacity-100">
                {formatINR(item.value)}
              </span>
              <div
                className="w-full rounded-t-xl bg-gradient-to-t from-brand-600 to-brand-400 transition-all duration-500 group-hover:from-brand-700 group-hover:to-brand-500"
                style={{ height: `${pct}%` }}
                title={`${item.label}: ${formatINR(item.value)}`}
              />
            </div>
          );
        })}
      </div>
      <div className="mt-2 flex gap-2">
        {data.map((item) => (
          <span key={item.label} className="flex-1 text-center text-[10px] font-medium text-slate-400">
            {item.label}
          </span>
        ))}
      </div>
    </div>
  );
}

export function Sparkline({
  values,
  height = 56,
  tone = "brand",
}: {
  values: number[];
  height?: number;
  tone?: "brand" | "amber" | "rose";
}) {
  if (values.length === 0) return null;
  const width = 240;
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = max - min || 1;
  const points = values
    .map((value, index) => {
      const x = (index / Math.max(1, values.length - 1)) * width;
      const y = height - 6 - ((value - min) / span) * (height - 12);
      return `${x},${y}`;
    })
    .join(" ");
  const stroke = tone === "amber" ? "#d97706" : tone === "rose" ? "#e11d48" : "#16a34a";
  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="w-full" role="img" aria-label="Price trend">
      <polyline
        points={points}
        fill="none"
        stroke={stroke}
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <polyline
        points={`0,${height} ${points} ${width},${height}`}
        fill={tone === "amber" ? "rgba(217,119,6,0.10)" : "rgba(22,163,74,0.10)"}
        stroke="none"
      />
    </svg>
  );
}
