"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  ChevronDown,
  LayoutDashboard,
  LogOut,
  MapPin,
  Menu,
  Package,
  Search,
  ShoppingBag,
  Sparkles,
  Truck,
  UserRound,
} from "lucide-react";

import { Logo } from "@/components/brand";
import { useAuth, useCart, useLocation, useToast } from "@/components/providers";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { api } from "@/lib/api";
import { POPULAR_PINCODES } from "@/lib/constants";
import { cn } from "@/lib/format";
import type { Category } from "@/lib/types";

export function SiteHeader() {
  const pathname = usePathname();
  const router = useRouter();
  const { user, loading, logout } = useAuth();
  const { cart, openCart } = useCart();
  const { pincode, serviceability, checking, setPincode } = useLocation();
  const { toast } = useToast();

  const [categories, setCategories] = useState<Category[]>([]);
  const [query, setQuery] = useState("");
  const [locationOpen, setLocationOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [pinDraft, setPinDraft] = useState(pincode);
  const [pinResult, setPinResult] = useState<typeof serviceability>(null);
  const accountRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    api<Category[]>("/categories")
      .then(setCategories)
      .catch(() => setCategories([]));
  }, []);

  useEffect(() => {
    setAccountOpen(false);
    setMobileOpen(false);
  }, [pathname]);

  useEffect(() => {
    function onClick(event: MouseEvent) {
      if (accountRef.current && !accountRef.current.contains(event.target as Node)) {
        setAccountOpen(false);
      }
    }
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, []);

  useEffect(() => {
    setPinDraft(pincode);
  }, [pincode]);

  function submitSearch(event: React.FormEvent) {
    event.preventDefault();
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      toast("Type at least 2 characters to search", "info");
      return;
    }
    router.push(`/search?q=${encodeURIComponent(trimmed)}`);
  }

  async function checkPin(value: string) {
    const result = await setPincode(value);
    setPinResult(result);
    if (result?.serviceable) {
      toast(`Delivering to ${value} in about ${result.eta_minutes ?? 12} minutes`);
    } else if (result) {
      toast(result.message, "error");
    }
  }

  async function handleLogout() {
    await logout();
    setAccountOpen(false);
    toast("Signed out");
    router.push("/");
  }

  const isActive = (href: string) =>
    href === "/" ? pathname === "/" : pathname.startsWith(href);

  const initials = user?.name
    ?.split(" ")
    .map((part) => part[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

  return (
    <div className="sticky top-0 z-50">
      <div className="bg-ink text-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-1.5 text-[11px] font-medium sm:px-6">
          <p className="flex items-center gap-1.5">
            <Sparkles className="h-3 w-3 text-lime" />
            Farm-fresh produce, sourced every morning in Hyderabad
          </p>
          <p className="hidden items-center gap-1.5 sm:flex">
            <Truck className="h-3 w-3 text-lime" />
            Free delivery over ₹199
          </p>
        </div>
      </div>

      <header className="border-b border-slate-200/80 bg-white/90 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-7xl items-center gap-2 px-3 sm:gap-4 sm:px-6">
          <button
            type="button"
            aria-label="Open menu"
            onClick={() => setMobileOpen((prev) => !prev)}
            className="grid h-10 w-10 place-items-center rounded-xl text-slate-600 transition hover:bg-slate-100 lg:hidden"
          >
            <Menu className="h-5 w-5" />
          </button>

          <Logo />

          <button
            type="button"
            onClick={() => setLocationOpen(true)}
            className="group ml-1 hidden items-center gap-2 rounded-2xl border border-slate-200 bg-white px-3 py-2 text-left transition hover:border-brand-300 hover:bg-brand-50/40 sm:flex"
          >
            <MapPin className="h-4 w-4 text-brand-600" />
            <span className="leading-tight">
              <span className="block text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                Deliver to
              </span>
              <span className="flex items-center gap-1 text-xs font-bold text-ink">
                {pincode || "Set pincode"}
                <span className="text-brand-600">·</span>
                <span className="text-brand-700">
                  {serviceability?.serviceable ? `${serviceability.eta_minutes ?? 12} min` : "Check"}
                </span>
              </span>
            </span>
            <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
          </button>

          <form onSubmit={submitSearch} className="relative hidden flex-1 md:block">
            <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search vegetables, fruits, milk…"
              className="h-11 w-full rounded-full border border-slate-200 bg-slate-50/80 pl-11 pr-24 text-sm outline-none transition focus:border-brand-400 focus:bg-white focus:ring-4 focus:ring-brand-500/10"
            />
            <button
              type="submit"
              className="absolute right-1.5 top-1/2 -translate-y-1/2 rounded-full bg-brand-600 px-4 py-1.5 text-xs font-bold text-white transition hover:bg-brand-700"
            >
              Search
            </button>
          </form>

          <nav className="hidden items-center gap-1 lg:flex">
            <Link
              href="/offers"
              className={cn(
                "rounded-full px-3 py-2 text-sm font-semibold text-slate-600 transition hover:bg-brand-50 hover:text-brand-700",
                isActive("/offers") && "text-brand-700",
              )}
            >
              Offers
            </Link>
            <Link
              href="/orders"
              className={cn(
                "rounded-full px-3 py-2 text-sm font-semibold text-slate-600 transition hover:bg-brand-50 hover:text-brand-700",
                isActive("/orders") && "text-brand-700",
              )}
            >
              Orders
            </Link>
          </nav>

          <div className="relative ml-auto flex items-center gap-1.5" ref={accountRef}>
            {loading ? (
              <div className="h-9 w-24 animate-pulse rounded-full bg-slate-100" />
            ) : user ? (
              <>
                <button
                  type="button"
                  onClick={() => setAccountOpen((prev) => !prev)}
                  className="flex items-center gap-2 rounded-full border border-slate-200 py-1 pl-1 pr-2 transition hover:border-brand-300 hover:bg-brand-50/50"
                >
                  <span className="grid h-8 w-8 place-items-center rounded-full bg-brand-600 text-xs font-bold text-white">
                    {initials || <UserRound className="h-4 w-4" />}
                  </span>
                  <span className="hidden max-w-24 truncate text-xs font-semibold text-ink sm:block">
                    {user.name.split(" ")[0]}
                  </span>
                  <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
                </button>

                {accountOpen ? (
                  <div className="absolute right-0 top-12 w-60 overflow-hidden rounded-2xl border border-slate-200 bg-white p-1.5 shadow-soft">
                    <div className="border-b border-slate-100 px-3 py-2.5">
                      <p className="truncate text-sm font-semibold text-ink">{user.name}</p>
                      <p className="truncate text-xs text-slate-500">{user.email}</p>
                    </div>
                    {user.role === "admin" ? (
                      <Link href="/admin" className="flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50">
                        <LayoutDashboard className="h-4 w-4 text-brand-600" /> Admin dashboard
                      </Link>
                    ) : null}
                    {user.role === "delivery_partner" ? (
                      <Link href="/delivery" className="flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50">
                        <Truck className="h-4 w-4 text-brand-600" /> Rider dashboard
                      </Link>
                    ) : null}
                    {user.role === "customer" ? (
                      <>
                        <Link href="/account" className="flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50">
                          <UserRound className="h-4 w-4 text-brand-600" /> My account
                        </Link>
                        <Link href="/orders" className="flex items-center gap-2 rounded-xl px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50">
                          <Package className="h-4 w-4 text-brand-600" /> My orders
                        </Link>
                      </>
                    ) : null}
                    <button
                      type="button"
                      onClick={() => void handleLogout()}
                      className="flex w-full items-center gap-2 rounded-xl px-3 py-2 text-sm font-medium text-rose-600 hover:bg-rose-50"
                    >
                      <LogOut className="h-4 w-4" /> Sign out
                    </button>
                  </div>
                ) : null}
              </>
            ) : (
              <>
                <Link href="/login" className="hidden sm:block">
                  <Button variant="ghost" size="sm">
                    Sign in
                  </Button>
                </Link>
                <Link href="/register" className="hidden sm:block">
                  <Button size="sm">Sign up</Button>
                </Link>
              </>
            )}

            <button
              type="button"
              onClick={openCart}
              aria-label="Open cart"
              className="relative grid h-10 w-10 place-items-center rounded-full bg-brand-600 text-white shadow-sm transition hover:bg-brand-700"
            >
              <ShoppingBag className="h-5 w-5" />
              {cart.itemCount > 0 ? (
                <span className="absolute -right-1 -top-1 grid h-5 min-w-5 place-items-center rounded-full bg-amber-400 px-1 text-[10px] font-extrabold text-ink ring-2 ring-white">
                  {cart.itemCount}
                </span>
              ) : null}
            </button>
          </div>
        </div>

        <div className="px-3 pb-3 md:hidden">
          <form onSubmit={submitSearch} className="relative">
            <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search vegetables, fruits, milk…"
              className="h-11 w-full rounded-full border border-slate-200 bg-slate-50 pl-11 pr-4 text-sm outline-none focus:border-brand-400 focus:bg-white"
            />
          </form>
        </div>

        <div className="border-t border-slate-100">
          <div className="no-scrollbar mx-auto flex max-w-7xl items-center gap-1 overflow-x-auto px-3 py-1.5 sm:px-6">
            <Link
              href="/category/all"
              className="whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-semibold text-slate-600 transition hover:bg-brand-50 hover:text-brand-700"
            >
              All products
            </Link>
            {categories.map((category) => (
              <Link
                key={category.id}
                href={`/category/${category.slug}`}
                className={cn(
                  "flex items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-semibold text-slate-600 transition hover:bg-brand-50 hover:text-brand-700",
                  pathname === `/category/${category.slug}` && "bg-brand-50 text-brand-700",
                )}
              >
                <span aria-hidden>{category.icon}</span>
                {category.name}
              </Link>
            ))}
          </div>
        </div>

        {mobileOpen ? (
          <div className="border-t border-slate-100 bg-white px-4 py-3 lg:hidden">
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  setMobileOpen(false);
                  setLocationOpen(true);
                }}
                className="flex items-center gap-2 rounded-2xl border border-slate-200 px-3 py-2.5 text-sm font-semibold text-slate-700"
              >
                <MapPin className="h-4 w-4 text-brand-600" />
                {pincode} · {serviceability?.serviceable ? `${serviceability.eta_minutes ?? 12} min` : "Check"}
              </button>
              <Link
                href="/offers"
                className="flex items-center gap-2 rounded-2xl border border-slate-200 px-3 py-2.5 text-sm font-semibold text-slate-700"
              >
                <Sparkles className="h-4 w-4 text-brand-600" /> Offers
              </Link>
              <Link
                href="/orders"
                className="flex items-center gap-2 rounded-2xl border border-slate-200 px-3 py-2.5 text-sm font-semibold text-slate-700"
              >
                <Package className="h-4 w-4 text-brand-600" /> Orders
              </Link>
              {user ? (
                <Link
                  href={user.role === "admin" ? "/admin" : user.role === "delivery_partner" ? "/delivery" : "/account"}
                  className="flex items-center gap-2 rounded-2xl border border-slate-200 px-3 py-2.5 text-sm font-semibold text-slate-700"
                >
                  <UserRound className="h-4 w-4 text-brand-600" /> Account
                </Link>
              ) : (
                <Link
                  href="/login"
                  className="flex items-center gap-2 rounded-2xl bg-brand-600 px-3 py-2.5 text-sm font-semibold text-white"
                >
                  <UserRound className="h-4 w-4" /> Sign in
                </Link>
              )}
            </div>
          </div>
        ) : null}
      </header>

      <Modal
        open={locationOpen}
        onClose={() => setLocationOpen(false)}
        title="Where should we deliver?"
        description="We currently deliver across Hyderabad. Enter your pincode to see the ETA."
        size="sm"
      >
        <div className="space-y-4">
          <div className="flex gap-2">
            <Input
              value={pinDraft}
              onChange={(event) => setPinDraft(event.target.value.replace(/\D/g, "").slice(0, 6))}
              placeholder="6-digit pincode"
              inputMode="numeric"
              maxLength={6}
              aria-label="Pincode"
            />
            <Button
              type="button"
              loading={checking}
              onClick={() => void checkPin(pinDraft)}
              disabled={pinDraft.length !== 6}
              className="shrink-0"
            >
              Check
            </Button>
          </div>

          <div>
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400">
              Popular in Hyderabad
            </p>
            <div className="flex flex-wrap gap-2">
              {POPULAR_PINCODES.map((code) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => {
                    setPinDraft(code);
                    void checkPin(code);
                  }}
                  className={cn(
                    "rounded-full border px-3 py-1.5 text-xs font-semibold transition",
                    code === pinDraft
                      ? "border-brand-500 bg-brand-50 text-brand-700"
                      : "border-slate-200 text-slate-600 hover:border-brand-300",
                  )}
                >
                  {code}
                </button>
              ))}
            </div>
          </div>

          {pinResult ? (
            <div
              className={cn(
                "rounded-2xl border p-4 text-sm",
                pinResult.serviceable
                  ? "border-brand-200 bg-brand-50 text-brand-800"
                  : "border-amber-200 bg-amber-50 text-amber-800",
              )}
            >
              <p className="font-semibold">{pinResult.message}</p>
              {pinResult.serviceable ? (
                <p className="mt-1 text-xs">
                  {pinResult.warehouse_name} · Free delivery over ₹199
                </p>
              ) : (
                <p className="mt-1 text-xs">Try 500032, 500034, 500033 or 500081.</p>
              )}
            </div>
          ) : null}

          <p className="text-xs text-slate-500">
            Your pincode helps us show accurate stock and delivery times. You can change it anytime.
          </p>
        </div>
      </Modal>
    </div>
  );
}
