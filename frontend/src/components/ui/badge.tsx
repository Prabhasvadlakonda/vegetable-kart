import type { ReactNode } from "react";

import { cn } from "@/lib/format";

export function Badge({
  children,
  tone = "brand",
  className,
}: {
  children: ReactNode;
  tone?: "brand" | "amber" | "rose" | "slate" | "sky" | "violet" | "white";
  className?: string;
}) {
  const tones: Record<string, string> = {
    brand: "bg-brand-100 text-brand-800 ring-brand-200",
    amber: "bg-amber-100 text-amber-800 ring-amber-200",
    rose: "bg-rose-100 text-rose-700 ring-rose-200",
    slate: "bg-slate-100 text-slate-700 ring-slate-200",
    sky: "bg-sky-100 text-sky-800 ring-sky-200",
    violet: "bg-violet-100 text-violet-700 ring-violet-200",
    white: "bg-white/90 text-ink ring-white/70 backdrop-blur",
  };
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-semibold ring-1 ring-inset",
        tones[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}
