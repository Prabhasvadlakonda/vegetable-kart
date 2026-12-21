"use client";

import { Minus, Plus } from "lucide-react";

import { cn } from "@/lib/format";

export function QtyStepper({
  value,
  onChange,
  min = 1,
  max = 20,
  size = "md",
  disabled,
}: {
  value: number;
  onChange: (next: number) => void;
  min?: number;
  max?: number;
  size?: "sm" | "md";
  disabled?: boolean;
}) {
  const btn =
    size === "sm"
      ? "h-7 w-7 rounded-lg"
      : "h-9 w-9 rounded-xl";
  return (
    <div
      className={cn(
        "inline-flex items-center gap-1 rounded-full bg-brand-600 p-1 text-white shadow-sm",
        disabled && "opacity-60",
      )}
    >
      <button
        type="button"
        disabled={disabled}
        aria-label="Decrease quantity"
        onClick={() => onChange(Math.max(min, value - 1))}
        className={cn(btn, "grid place-items-center bg-white/15 transition hover:bg-white/25")}
      >
        <Minus className={size === "sm" ? "h-3 w-3" : "h-4 w-4"} />
      </button>
      <span className={cn("min-w-6 text-center font-bold tabular-nums", size === "sm" ? "text-sm" : "text-base")}>
        {value}
      </span>
      <button
        type="button"
        disabled={disabled || value >= max}
        aria-label="Increase quantity"
        onClick={() => onChange(Math.min(max, value + 1))}
        className={cn(btn, "grid place-items-center bg-white/15 transition hover:bg-white/25 disabled:opacity-40")}
      >
        <Plus className={size === "sm" ? "h-3 w-3" : "h-4 w-4"} />
      </button>
    </div>
  );
}
