"use client";

import { useEffect, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { IndianRupee, LogOut, Store, Truck, UserRound } from "lucide-react";

import { LogoMark } from "@/components/brand";
import { useAuth } from "@/components/providers";
import { PageLoader } from "@/components/ui/states";
import { cn } from "@/lib/format";

const NAV = [
  { href: "/delivery", label: "Deliveries", icon: Truck },
  { href: "/delivery/earnings", label: "Earnings", icon: IndianRupee },
];

export function DeliveryShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const { user, loading, logout } = useAuth();

  useEffect(() => {
    if (loading) return;
    if (!user) {
      router.replace(`/login?next=${encodeURIComponent(pathname || "/delivery")}`);
      return;
    }
    if (user.role !== "delivery_partner") {
      router.replace(user.role === "admin" ? "/admin" : "/");
    }
  }, [loading, user, router, pathname]);

  if (loading || !user || user.role !== "delivery_partner") {
    return <PageLoader label="Starting your rider shift…" />;
  }

  const active = (href: string) =>
    href === "/delivery" ? pathname === "/delivery" || pathname.startsWith("/delivery/orders") : pathname.startsWith(href);

  async function handleLogout() {
    await logout();
    router.push("/login");
  }

  return (
    <div className="min-h-screen bg-[#f5f7f4] pb-24">
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/90 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-3xl items-center gap-3 px-4">
          <Link href="/delivery" className="flex items-center gap-2.5">
            <LogoMark className="h-9 w-9" />
            <span className="leading-none">
              <span className="block text-sm font-extrabold tracking-tight text-ink">
                Rider <span className="text-brand-600">workspace</span>
              </span>
              <span className="mt-1 block text-[10px] font-semibold uppercase tracking-[0.18em] text-slate-400">
                Vegetable Kart
              </span>
            </span>
          </Link>

          <div className="ml-auto flex items-center gap-1.5">
            <Link
              href="/"
              className="hidden items-center gap-1.5 rounded-full px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-100 sm:inline-flex"
            >
              <Store className="h-3.5 w-3.5" /> Store
            </Link>
            <span className="grid h-9 w-9 place-items-center rounded-full bg-brand-100 text-xs font-bold text-brand-700">
              {user.name.slice(0, 1).toUpperCase()}
            </span>
            <button
              type="button"
              onClick={() => void handleLogout()}
              className="grid h-9 w-9 place-items-center rounded-full text-slate-400 transition hover:bg-rose-50 hover:text-rose-600"
              aria-label="Sign out"
            >
              <LogOut className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-4 py-5 sm:py-7">{children}</main>

      <nav className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl">
        <div className="mx-auto grid max-w-3xl grid-cols-3 px-2 py-1.5">
          {NAV.map((item) => {
            const Icon = item.icon;
            const isActive = active(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "flex flex-col items-center gap-0.5 rounded-xl py-1.5 text-[10px] font-semibold transition",
                  isActive ? "text-brand-700" : "text-slate-500",
                )}
              >
                <Icon className="h-5 w-5" />
                {item.label}
              </Link>
            );
          })}
          <Link
            href="/delivery/profile"
            className={cn(
              "flex flex-col items-center gap-0.5 rounded-xl py-1.5 text-[10px] font-semibold transition",
              pathname.startsWith("/delivery/profile") ? "text-brand-700" : "text-slate-500",
            )}
          >
            <UserRound className="h-5 w-5" />
            Profile
          </Link>
        </div>
      </nav>
    </div>
  );
}
