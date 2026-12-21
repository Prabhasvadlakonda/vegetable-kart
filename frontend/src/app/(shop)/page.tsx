"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { motion } from "framer-motion";
import {
  ArrowRight,
  BadgeCheck,
  Clock3,
  Copy,
  Leaf,
  MapPin,
  Search,
  ShieldCheck,
  Sparkles,
  Star,
  Tag,
  Truck,
} from "lucide-react";

import { ProductCard } from "@/components/product-card";
import { useLocation, useToast } from "@/components/providers";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { SectionHeading } from "@/components/ui/card";
import { api } from "@/lib/api";
import { POPULAR_PINCODES, RECENT_KEY } from "@/lib/constants";
import { cn, formatINR } from "@/lib/format";
import type {
  HomePayload,
  Product,
  PublicCoupon,
  Recommendations,
} from "@/lib/types";

export default function HomePage() {
  const { serviceability, pincode } = useLocation();
  const { toast } = useToast();
  const [home, setHome] = useState<HomePayload | null>(null);
  const [coupons, setCoupons] = useState<PublicCoupon[]>([]);
  const [recommended, setRecommended] = useState<Recommendations | null>(null);
  const [recent, setRecent] = useState<Product[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const [homeData, couponData, recData] = await Promise.all([
          api<HomePayload>("/home"),
          api<PublicCoupon[]>("/coupons/public").catch(() => []),
          api<Recommendations>("/ai/recommendations?limit=6").catch(() => null),
        ]);
        if (cancelled) return;
        setHome(homeData);
        setCoupons(couponData);
        setRecommended(recData);
      } catch (err) {
        if (!cancelled) setError(err instanceof Error ? err.message : "Could not load the store");
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(RECENT_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Product[];
        if (Array.isArray(parsed)) setRecent(parsed.slice(0, 6));
      }
    } catch {
      /* ignore */
    }
  }, []);

  const heroImages = useMemo(
    () => [
      { src: "/products/tomato.jpg", alt: "Fresh tomatoes" },
      { src: "/products/spinach.jpg", alt: "Leafy spinach" },
      { src: "/products/apple.jpg", alt: "Shimla apples" },
      { src: "/products/carrot.jpg", alt: "Ooty carrots" },
      { src: "/products/milk.jpg", alt: "Farm fresh milk" },
      { src: "/products/banana.jpg", alt: "Ripe bananas" },
      { src: "/products/broccoli.jpg", alt: "Broccoli" },
      { src: "/products/strawberry.jpg", alt: "Strawberries" },
    ],
    [],
  );

  async function copyCode(code: string) {
    try {
      await navigator.clipboard.writeText(code);
      toast(`Coupon ${code} copied. Apply it at checkout.`);
    } catch {
      toast(`Use code ${code} at checkout`, "info");
    }
  }

  if (error) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-20 text-center">
        <h1 className="text-2xl font-bold text-ink">We couldn&apos;t load the market</h1>
        <p className="mt-2 text-sm text-slate-500">{error}</p>
        <Button className="mt-6" onClick={() => window.location.reload()}>
          Try again
        </Button>
      </div>
    );
  }

  return (
    <div className="overflow-hidden">
      {/* Hero */}
      <section className="relative">
        <div className="absolute inset-0 bg-gradient-to-br from-brand-50 via-cream to-amber-50/60" />
        <div
          className="absolute inset-0 opacity-70"
          style={{
            backgroundImage: "radial-gradient(rgba(15,122,61,0.10) 1px, transparent 1px)",
            backgroundSize: "18px 18px",
          }}
        />
        <div className="absolute -left-24 top-10 h-72 w-72 rounded-full bg-brand-200/40 blur-3xl" />
        <div className="absolute -right-20 bottom-0 h-80 w-80 rounded-full bg-lime/20 blur-3xl" />
        <div className="absolute right-1/3 top-0 h-40 w-40 rounded-full bg-amber-200/40 blur-3xl" />
        <div className="relative mx-auto grid max-w-7xl gap-10 px-4 pb-14 pt-10 sm:px-6 lg:grid-cols-[1.05fr_0.95fr] lg:items-center lg:pb-20 lg:pt-16">
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
          >
            <div className="inline-flex items-center gap-2 rounded-full border border-brand-200 bg-white/80 px-3 py-1.5 text-xs font-semibold text-brand-800 shadow-sm backdrop-blur">
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-brand-500 opacity-75" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-brand-600" />
              </span>
              Now delivering across Hyderabad
              <span className="rounded-full bg-brand-600 px-2 py-0.5 text-[10px] font-bold text-white">
                10–30 min
              </span>
            </div>

            <h1 className="mt-5 text-balance text-4xl font-extrabold leading-[1.05] tracking-tight text-ink sm:text-5xl lg:text-6xl">
              Farm-fresh produce,{" "}
              <span className="relative whitespace-nowrap text-brand-700">
                at your door
                <svg
                  className="absolute -bottom-2 left-0 h-3 w-full text-lime"
                  viewBox="0 0 300 12"
                  preserveAspectRatio="none"
                  aria-hidden
                >
                  <path d="M2 9C70 2 160 2 298 7" stroke="currentColor" strokeWidth="5" fill="none" strokeLinecap="round" />
                </svg>
              </span>{" "}
              <span className="relative inline-block">
                <span
                  className="absolute inset-x-0 bottom-1.5 h-3 -rotate-1 rounded-full bg-amber-300/70 sm:h-4"
                  aria-hidden
                />
                <span className="relative">in minutes.</span>
              </span>
            </h1>

            <p className="mt-6 max-w-xl text-base leading-relaxed text-slate-600 sm:text-lg">
              Handpicked vegetables, seasonal fruits and everyday groceries from trusted
              Hyderabad farms. Order before 7 PM and we&apos;ll pick it fresh the same day.
            </p>

            <div className="mt-7 flex flex-wrap items-center gap-3">
              <Link href="/category/all" className="group">
                <Button size="lg" className="shadow-lift">
                  Shop fresh produce <ArrowRight className="h-4 w-4 transition group-hover:translate-x-0.5" />
                </Button>
              </Link>
              <Link href="/offers">
                <Button size="lg" variant="secondary">
                  <Sparkles className="h-4 w-4 text-brand-600" /> Today&apos;s offers
                </Button>
              </Link>
            </div>

            <button
              type="button"
              onClick={() => void copyCode("FIRST30")}
              className="group mt-5 flex w-full max-w-md items-center gap-3 rounded-2xl border border-dashed border-brand-300 bg-white/80 p-2.5 pr-3 text-left shadow-sm backdrop-blur transition hover:-translate-y-0.5 hover:border-brand-500 hover:shadow-card"
            >
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-brand-500 to-brand-700 text-white shadow-sm">
                <Tag className="h-4 w-4" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-xs font-extrabold text-ink">30% OFF your first order</span>
                <span className="block truncate text-[11px] text-slate-500">
                  Min. order ₹149 · tap to copy
                </span>
              </span>
              <span className="shrink-0 rounded-lg border border-brand-200 bg-brand-50 px-2 py-1 text-[11px] font-extrabold tracking-wider text-brand-700 transition group-hover:bg-brand-100">
                FIRST30
              </span>
              <Copy className="h-3.5 w-3.5 shrink-0 text-brand-500" />
            </button>

            <div className="mt-8 grid max-w-lg grid-cols-3 gap-3">
              <HeroStat icon={<Clock3 className="h-4 w-4" />} value={`${serviceability?.eta_minutes ?? home?.eta_minutes ?? 15} min`} label="Average delivery" />
              <HeroStat icon={<Leaf className="h-4 w-4" />} value="120+" label="Farm partners" />
              <HeroStat icon={<Star className="h-4 w-4" />} value="4.8/5" label="Customer rating" />
            </div>

            <div className="mt-7 flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <span className="inline-flex items-center gap-1.5 font-semibold text-ink">
                <MapPin className="h-3.5 w-3.5 text-brand-600" /> Delivering to {pincode}
              </span>
              <span className="text-slate-300">·</span>
              <span>{serviceability?.warehouse_name ?? "Hyderabad fresh hub"}</span>
              {!serviceability?.serviceable ? (
                <Link href="/#areas" className="font-semibold text-brand-700 underline-offset-2 hover:underline">
                  Check another pincode
                </Link>
              ) : null}
            </div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.7, delay: 0.1 }}
            className="relative mx-auto w-full max-w-lg"
          >
            <motion.div
              animate={{ y: [0, -6, 0] }}
              transition={{ duration: 5, repeat: Infinity, ease: "easeInOut" }}
              className="mb-3 inline-flex items-center gap-2 rounded-2xl border border-white/70 bg-white/95 px-4 py-2.5 shadow-soft backdrop-blur"
            >
              <span className="grid h-9 w-9 place-items-center rounded-xl bg-brand-100 text-brand-700">
                <Truck className="h-4 w-4" />
              </span>
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Arriving in</p>
                <p className="text-sm font-extrabold text-ink">{serviceability?.eta_minutes ?? home?.eta_minutes ?? 15} minutes</p>
              </div>
            </motion.div>

            <div className="relative -mx-4 px-4 py-2 sm:-mx-8 sm:px-8">
              <div className="no-scrollbar flex snap-x gap-3 overflow-x-auto">
                {heroImages.map((image) => (
                  <div
                    key={image.src}
                    className="h-36 w-36 shrink-0 snap-start overflow-hidden rounded-3xl border-4 border-white bg-brand-100 shadow-card sm:h-44 sm:w-44"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={image.src} alt={image.alt} className="h-full w-full object-cover" />
                  </div>
                ))}
              </div>
              <div className="pointer-events-none absolute inset-y-0 right-0 w-6 bg-gradient-to-l from-brand-50 to-transparent sm:w-10" />
            </div>

            <motion.div
              animate={{ y: [0, 6, 0] }}
              transition={{ duration: 6, repeat: Infinity, ease: "easeInOut" }}
              className="mt-3 flex justify-end"
            >
              <div className="inline-flex items-center gap-2 rounded-2xl border border-white/70 bg-white/95 px-4 py-2.5 shadow-soft backdrop-blur">
                <span className="grid h-9 w-9 place-items-center rounded-xl bg-amber-100 text-amber-700">
                  <BadgeCheck className="h-4 w-4" />
                </span>
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Freshness promise</p>
                  <p className="text-sm font-extrabold text-ink">100% or refunded</p>
                </div>
              </div>
            </motion.div>
          </motion.div>
        </div>
      </section>

      {/* Trust strip */}
      <section className="border-y border-slate-200/70 bg-white">
        <div className="mx-auto grid max-w-7xl grid-cols-2 gap-4 px-4 py-5 sm:px-6 lg:grid-cols-4">
          {[
            { icon: <Clock3 className="h-4 w-4" />, title: "10–30 min delivery", text: "From hubs near you" },
            { icon: <Leaf className="h-4 w-4" />, title: "Sourced this morning", text: "Never cold-stored for weeks" },
            { icon: <ShieldCheck className="h-4 w-4" />, title: "Hygienic packing", text: "Sealed & temperature-aware" },
            { icon: <BadgeCheck className="h-4 w-4" />, title: "Freshness guarantee", text: "Not happy? Instant refund" },
          ].map((item) => (
            <div key={item.title} className="flex items-center gap-3">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-brand-50 text-brand-700">
                {item.icon}
              </span>
              <div>
                <p className="text-sm font-bold text-ink">{item.title}</p>
                <p className="text-xs text-slate-500">{item.text}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Categories */}
      <section id="categories" className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
        <SectionHeading
          eyebrow="Shop by category"
          title="Everything for a fresh kitchen"
          description="From everyday onions and tomatoes to organic greens and breakfast staples."
          action={
            <Link href="/category/all" className="inline-flex items-center gap-1 text-sm font-semibold text-brand-700 hover:text-brand-800">
              View all <ArrowRight className="h-4 w-4" />
            </Link>
          }
        />
        <div className="mt-7 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-7">
          {home
            ? home.categories.map((category, index) => (
                <motion.div
                  key={category.id}
                  initial={{ opacity: 0, y: 12 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true }}
                  transition={{ delay: index * 0.04 }}
                >
                  <Link
                    href={`/category/${category.slug}`}
                    className="group flex h-full flex-col items-center rounded-3xl border border-slate-200/70 bg-white px-3 py-5 text-center shadow-sm transition hover:-translate-y-1 hover:border-brand-300 hover:shadow-card"
                  >
                    <span className="grid h-14 w-14 place-items-center rounded-2xl bg-gradient-to-br from-brand-50 to-brand-100 text-3xl transition group-hover:scale-105">
                      {category.icon}
                    </span>
                    <span className="mt-3 text-sm font-bold leading-tight text-ink">{category.name}</span>
                    <span className="mt-1 text-[11px] text-slate-400">{category.product_count} items</span>
                  </Link>
                </motion.div>
              ))
            : Array.from({ length: 7 }).map((_, index) => (
                <div
                  key={index}
                  className="flex h-full flex-col items-center rounded-3xl border border-slate-200/70 bg-white px-3 py-5 shadow-sm"
                >
                  <div className="h-14 w-14 animate-pulse rounded-2xl bg-slate-100" />
                  <div className="mt-3 h-3.5 w-20 animate-pulse rounded-full bg-slate-200/80" />
                  <div className="mt-2 h-2.5 w-12 animate-pulse rounded-full bg-slate-100" />
                </div>
              ))}
        </div>
      </section>

      {/* Bestsellers */}
      <section className="bg-white py-12">
        <div className="mx-auto max-w-7xl px-4 sm:px-6">
          <SectionHeading
            eyebrow="Loved by Hyderabad"
            title="This week's bestsellers"
            description="The vegetables and fruits our customers reorder the most."
            action={
              <Link href="/category/all?sort=popular" className="inline-flex items-center gap-1 text-sm font-semibold text-brand-700 hover:text-brand-800">
                Shop all <ArrowRight className="h-4 w-4" />
              </Link>
            }
          />
          <div className="mt-7 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
            {home
              ? home.bestsellers.slice(0, 10).map((product, index) => (
                  <ProductCard key={product.id} product={product} index={index} />
                ))
              : Array.from({ length: 10 }).map((_, index) => <ProductCardSkeleton key={index} />)}
          </div>
        </div>
      </section>

      {/* Offer banner */}
      {coupons.length > 0 ? (
        <section className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
          <div className="relative overflow-hidden rounded-4xl bg-gradient-to-br from-brand-700 via-brand-800 to-ink px-6 py-8 text-white shadow-lift sm:px-10">
            <div className="absolute -right-16 -top-16 h-56 w-56 rounded-full bg-lime/20 blur-2xl" />
            <div className="absolute bottom-0 right-10 hidden text-[120px] leading-none opacity-10 sm:block">🥬</div>
            <div className="relative grid gap-6 lg:grid-cols-[1fr_1.1fr] lg:items-center">
              <div>
                <Badge tone="white" className="mb-3">
                  <Sparkles className="h-3 w-3" /> Limited-time savings
                </Badge>
                <h2 className="text-3xl font-extrabold tracking-tight sm:text-4xl">
                  Fresh prices, extra savings.
                </h2>
                <p className="mt-2 max-w-md text-sm text-white/75">
                  Stack a coupon on top of our everyday low prices. Tap any code to copy it,
                  then apply at checkout.
                </p>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                {coupons.slice(0, 4).map((coupon) => (
                  <button
                    key={coupon.code}
                    type="button"
                    onClick={() => void copyCode(coupon.code)}
                    className="group flex items-center justify-between gap-3 rounded-2xl border border-white/15 bg-white/10 p-3 text-left backdrop-blur transition hover:bg-white/15"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-extrabold tracking-wide text-lime">{coupon.code}</p>
                      <p className="truncate text-xs text-white/70">{coupon.description}</p>
                      <p className="mt-1 text-[10px] uppercase tracking-wide text-white/50">
                        Min. {formatINR(coupon.min_order_paise)}
                      </p>
                    </div>
                    <Copy className="h-4 w-4 shrink-0 text-white/60 transition group-hover:text-white" />
                  </button>
                ))}
              </div>
            </div>
          </div>
        </section>
      ) : null}

      {/* Fresh arrivals */}
      <section className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
        <SectionHeading
          eyebrow="Just arrived"
          title="Fresh arrivals today"
          description="New harvests added this morning — grab them while they last."
        />
        <div className="mt-7 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
          {home
            ? home.fresh_arrivals.slice(0, 10).map((product, index) => (
                <ProductCard key={product.id} product={product} index={index} />
              ))
            : Array.from({ length: 10 }).map((_, index) => <ProductCardSkeleton key={index} />)}
        </div>
      </section>

      {/* AI recommendations */}
      {recommended && recommended.items.length > 0 ? (
        <section className="bg-white py-12">
          <div className="mx-auto max-w-7xl px-4 sm:px-6">
            <SectionHeading
              eyebrow="Smart picks"
              title="Picked for your kitchen"
              description="Personalised suggestions from our AI, based on what Hyderabad is cooking."
              action={
                <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-50 px-3 py-1.5 text-xs font-semibold text-brand-700">
                  <Sparkles className="h-3.5 w-3.5" /> {recommended.strategy}
                </span>
              }
            />
            <div className="mt-7 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
              {recommended.items.slice(0, 6).map((item, index) => (
                <div key={item.product.id} className="flex flex-col gap-1.5">
                  <ProductCard product={item.product} index={index} compact />
                  <p className="px-1 text-[11px] font-medium text-brand-700">{item.reason}</p>
                </div>
              ))}
            </div>
          </div>
        </section>
      ) : null}

      {/* Recently viewed */}
      {recent.length > 0 ? (
        <section className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
          <SectionHeading eyebrow="Welcome back" title="Recently viewed" />
          <div className="no-scrollbar mt-6 flex gap-3 overflow-x-auto pb-2">
            {recent.map((product, index) => (
              <div key={product.id} className="w-40 shrink-0 sm:w-48">
                <ProductCard product={product} index={index} compact />
              </div>
            ))}
          </div>
        </section>
      ) : null}

      {/* Why us */}
      <section id="why" className="bg-gradient-to-b from-cream to-brand-50/60 py-14">
        <div className="mx-auto grid max-w-7xl gap-10 px-4 sm:px-6 lg:grid-cols-2 lg:items-center">
          <div className="relative">
            <div className="grid grid-cols-2 gap-3">
              {[
                ["/products/broccoli.jpg", "Broccoli"],
                ["/products/strawberry.jpg", "Strawberries"],
                ["/products/onion.jpg", "Onions"],
                ["/products/paneer.jpg", "Paneer"],
              ].map(([src, alt], index) => (
                <div
                  key={src}
                  className={cn(
                    "overflow-hidden rounded-3xl border-4 border-white shadow-card",
                    index % 3 === 0 ? "aspect-[4/5]" : "aspect-square",
                  )}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={src} alt={alt} className="h-full w-full object-cover" />
                </div>
              ))}
            </div>
            <div className="absolute -bottom-4 left-1/2 flex -translate-x-1/2 items-center gap-2 rounded-2xl bg-white px-4 py-2.5 shadow-soft">
              <Leaf className="h-4 w-4 text-brand-600" />
              <span className="text-xs font-bold text-ink">Sourced from 120+ local farms</span>
            </div>
          </div>

          <div>
            <Badge tone="brand" className="mb-3">The Vegetable Kart difference</Badge>
            <h2 className="text-3xl font-extrabold tracking-tight text-ink sm:text-4xl">
              Fresher because it never sits in a warehouse.
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-slate-600">
              We buy small batches every morning from farms around Hyderabad, sort them at
              neighbourhood hubs, and dispatch within hours. That&apos;s why our greens stay
              crisp and our fruit tastes like it should.
            </p>
            <div className="mt-6 space-y-3">
              {[
                ["Morning harvest, same-day delivery", "Produce is procured and packed within hours — not weeks."],
                ["Honest, per-unit pricing", "Clear weights, MRP and discounts. No surprise charges at checkout."],
                ["Live tracking & OTP handover", "Follow your rider in real time and confirm delivery with a secure OTP."],
                ["Real humans on support", "Freshness issue? We refund or replace, no lengthy forms."],
              ].map(([title, text]) => (
                <div key={title} className="flex gap-3 rounded-2xl border border-white bg-white/70 p-4 backdrop-blur">
                  <BadgeCheck className="mt-0.5 h-5 w-5 shrink-0 text-brand-600" />
                  <div>
                    <p className="text-sm font-bold text-ink">{title}</p>
                    <p className="mt-0.5 text-xs leading-relaxed text-slate-500">{text}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </section>

      {/* Delivery areas */}
      <section id="areas" className="mx-auto max-w-7xl px-4 py-14 sm:px-6">
        <div className="grid gap-8 rounded-4xl border border-slate-200 bg-white p-6 shadow-card sm:p-10 lg:grid-cols-[1fr_1fr] lg:items-center">
          <div>
            <Badge tone="amber" className="mb-3">
              <MapPin className="h-3 w-3" /> Hyderabad-first
            </Badge>
            <h2 className="text-2xl font-extrabold tracking-tight text-ink sm:text-3xl">
              Delivering across the city, hub by hub.
            </h2>
            <p className="mt-2 text-sm text-slate-500">
              We&apos;re live in Gachibowli, Banjara Hills, Jubilee Hills, Madhapur, Kondapur,
              HITEC City and nearby neighbourhoods — with more hubs opening every month.
            </p>
          </div>
          <div>
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-400">
              Check a pincode
            </p>
            <div className="flex flex-wrap gap-2">
              {POPULAR_PINCODES.map((code) => (
                <Link
                  key={code}
                  href={`/search?pincode=${code}`}
                  className="rounded-full border border-slate-200 px-3.5 py-2 text-xs font-semibold text-slate-600 transition hover:border-brand-400 hover:bg-brand-50 hover:text-brand-700"
                >
                  {code}
                </Link>
              ))}
            </div>
            <div className="mt-4 flex items-center gap-2 rounded-2xl bg-brand-50 px-4 py-3 text-sm text-brand-800">
              <Search className="h-4 w-4" />
              <span>
                Current hub: <strong>{serviceability?.warehouse_name ?? "Gachibowli Fresh Hub"}</strong>
              </span>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}

function ProductCardSkeleton() {
  return (
    <div className="flex flex-col overflow-hidden rounded-3xl border border-slate-200/70 bg-white p-2.5 shadow-sm">
      <div className="aspect-square animate-pulse rounded-2xl bg-slate-100" />
      <div className="flex flex-1 flex-col px-1.5 pb-1 pt-3">
        <div className="h-3.5 w-3/4 animate-pulse rounded-full bg-slate-200/80" />
        <div className="mt-2 h-2.5 w-1/2 animate-pulse rounded-full bg-slate-100" />
        <div className="mt-3 h-2.5 w-2/3 animate-pulse rounded-full bg-slate-100" />
        <div className="mt-auto flex items-center justify-between pt-3">
          <div className="h-4 w-14 animate-pulse rounded-full bg-slate-200/80" />
          <div className="h-9 w-16 animate-pulse rounded-full bg-slate-100" />
        </div>
      </div>
    </div>
  );
}

function HeroStat({
  icon,
  value,
  label,
}: {
  icon: React.ReactNode;
  value: string;
  label: string;
}) {
  return (
    <div className="rounded-2xl border border-white/70 bg-white/70 p-3 backdrop-blur">
      <span className="inline-flex items-center gap-1 text-brand-700">{icon}</span>
      <p className="mt-1 text-lg font-extrabold tracking-tight text-ink">{value}</p>
      <p className="text-[10px] font-medium uppercase tracking-wide text-slate-400">{label}</p>
    </div>
  );
}
