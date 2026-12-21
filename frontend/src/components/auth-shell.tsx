import type { ReactNode } from "react";
import Link from "next/link";
import { BadgeCheck, Leaf, ShieldCheck, Truck } from "lucide-react";

import { Logo } from "@/components/brand";

export function AuthShell({
  title,
  subtitle,
  children,
  footer,
}: {
  title: string;
  subtitle: string;
  children: ReactNode;
  footer?: ReactNode;
}) {
  return (
    <div className="mx-auto grid min-h-[calc(100vh-8rem)] max-w-7xl gap-8 px-4 py-8 sm:px-6 lg:grid-cols-[1.05fr_0.95fr] lg:items-stretch lg:py-12">
      <div className="relative hidden overflow-hidden rounded-4xl bg-gradient-to-br from-brand-800 via-brand-700 to-ink p-10 text-white shadow-lift lg:flex lg:flex-col lg:justify-between">
        <div className="absolute -right-16 -top-16 h-72 w-72 rounded-full bg-lime/20 blur-3xl" />
        <div className="absolute bottom-0 left-0 text-[180px] leading-none opacity-5">🥬</div>
        <div className="relative">
          <Logo />
          <h2 className="mt-10 max-w-md text-4xl font-extrabold leading-tight tracking-tight">
            The freshest aisle in Hyderabad, now on your phone.
          </h2>
          <p className="mt-3 max-w-sm text-sm leading-relaxed text-white/70">
            Vegetables, fruits and daily essentials — handpicked each morning and delivered
            in 10–30 minutes with live tracking.
          </p>

          <div className="mt-8 space-y-3">
            {[
              { icon: <Truck className="h-4 w-4" />, text: "10–30 minute delivery from hubs near you" },
              { icon: <Leaf className="h-4 w-4" />, text: "Sourced fresh every morning, never cold-stored" },
              { icon: <ShieldCheck className="h-4 w-4" />, text: "OTP handover & freshness guarantee" },
            ].map((item) => (
              <div key={item.text} className="flex items-center gap-2.5 text-sm text-white/80">
                <span className="grid h-8 w-8 place-items-center rounded-xl bg-white/10 text-lime">
                  {item.icon}
                </span>
                {item.text}
              </div>
            ))}
          </div>
        </div>

        <div className="relative mt-10 flex gap-2">
          {["/products/tomato.jpg", "/products/spinach.jpg", "/products/apple.jpg", "/products/carrot.jpg"].map((src) => (
            <span key={src} className="h-20 flex-1 overflow-hidden rounded-2xl border-2 border-white/20">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={src} alt="Fresh produce" className="h-full w-full object-cover" />
            </span>
          ))}
        </div>
      </div>

      <div className="flex flex-col justify-center rounded-4xl border border-slate-200/70 bg-white p-6 shadow-card sm:p-10">
        <div className="mx-auto w-full max-w-md">
          <div className="lg:hidden">
            <Logo />
          </div>
          <div className="mt-6 lg:mt-0">
            <BadgeCheck className="h-8 w-8 text-brand-600" />
            <h1 className="mt-3 text-3xl font-extrabold tracking-tight text-ink">{title}</h1>
            <p className="mt-1 text-sm text-slate-500">{subtitle}</p>
          </div>
          <div className="mt-6">{children}</div>
          {footer ? <div className="mt-6 text-center text-sm text-slate-500">{footer}</div> : null}
          <p className="mt-6 text-center text-[11px] leading-relaxed text-slate-400">
            By continuing you agree to Vegetable Kart&apos;s{" "}
            <Link href="/" className="underline decoration-slate-300 underline-offset-2">terms</Link> and{" "}
            <Link href="/" className="underline decoration-slate-300 underline-offset-2">privacy policy</Link>.
          </p>
        </div>
      </div>
    </div>
  );
}
