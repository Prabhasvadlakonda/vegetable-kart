import Link from "next/link";
import { Leaf } from "lucide-react";

import { cn } from "@/lib/format";

export function LogoMark({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "relative grid place-items-center rounded-2xl bg-gradient-to-br from-brand-500 to-brand-700 text-white shadow-sm",
        className ?? "h-10 w-10",
      )}
    >
      <Leaf className="h-5 w-5" strokeWidth={2.4} />
      <span className="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full bg-lime ring-2 ring-white" />
    </span>
  );
}

export function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <Link href="/" className="group flex items-center gap-2.5" aria-label="Vegetable Kart home">
      <LogoMark />
      <span className="leading-none">
        <span className="block text-[15px] font-extrabold tracking-tight text-ink sm:text-base">
          Vegetable <span className="text-brand-600">Kart</span>
        </span>
        {!compact ? (
          <span className="mt-1 block text-[10px] font-semibold uppercase tracking-[0.22em] text-slate-400">
            Farm to doorstep
          </span>
        ) : null}
      </span>
    </Link>
  );
}
