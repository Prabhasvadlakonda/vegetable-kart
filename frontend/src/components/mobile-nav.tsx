"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { Home, Search, ShoppingBag, UserRound, Package } from "lucide-react";

import { useAuth, useCart } from "@/components/providers";
import { cn } from "@/lib/format";

export function MobileNav() {
  const pathname = usePathname();
  const { cart, openCart } = useCart();
  const { user } = useAuth();

  const accountHref = user
    ? user.role === "admin"
      ? "/admin"
      : user.role === "delivery_partner"
        ? "/delivery"
        : "/account"
    : "/login";

  const items = [
    { href: "/", label: "Home", icon: Home },
    { href: "/search", label: "Search", icon: Search },
    { href: "/orders", label: "Orders", icon: Package },
    { href: accountHref, label: user ? "Account" : "Sign in", icon: UserRound },
  ];

  return (
    <nav className="fixed inset-x-0 bottom-0 z-50 border-t border-slate-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl sm:hidden">
      <div className="grid grid-cols-5 items-end px-1 py-1.5">
        {items.slice(0, 2).map((item) => {
          const Icon = item.icon;
          const active = item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "flex flex-col items-center gap-0.5 rounded-xl py-1.5 text-[10px] font-semibold text-slate-500",
                active && "text-brand-700",
              )}
            >
              <Icon className="h-5 w-5" />
              {item.label}
            </Link>
          );
        })}

        <button
          type="button"
          onClick={openCart}
          className="relative -mt-6 flex flex-col items-center gap-0.5 text-[10px] font-semibold text-brand-700"
        >
          <span className="grid h-14 w-14 place-items-center rounded-full bg-brand-600 text-white shadow-lift ring-4 ring-cream">
            <ShoppingBag className="h-6 w-6" />
            {cart.itemCount > 0 ? (
              <span className="absolute right-2 top-0 grid h-5 min-w-5 place-items-center rounded-full bg-amber-400 px-1 text-[10px] font-extrabold text-ink ring-2 ring-white">
                {cart.itemCount}
              </span>
            ) : null}
          </span>
          Cart
        </button>

        {items.slice(2).map((item) => {
          const Icon = item.icon;
          const active = item.href === "/" ? pathname === "/" : pathname.startsWith(item.href);
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "flex flex-col items-center gap-0.5 rounded-xl py-1.5 text-[10px] font-semibold text-slate-500",
                active && "text-brand-700",
              )}
            >
              <Icon className="h-5 w-5" />
              {item.label}
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
