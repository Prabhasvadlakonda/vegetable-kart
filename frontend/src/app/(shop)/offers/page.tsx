"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArrowRight, BadgePercent, Copy, Sparkles, Tag } from "lucide-react";

import { ProductCard } from "@/components/product-card";
import { useToast } from "@/components/providers";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { SectionHeading } from "@/components/ui/card";
import { PageLoader } from "@/components/ui/states";
import { api } from "@/lib/api";
import { formatINR } from "@/lib/format";
import type { Offer, Product, ProductList, PublicCoupon } from "@/lib/types";

export default function OffersPage() {
  const { toast } = useToast();
  const [coupons, setCoupons] = useState<PublicCoupon[]>([]);
  const [offers, setOffers] = useState<Offer[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      try {
        const [couponData, offerData, productData] = await Promise.all([
          api<PublicCoupon[]>("/coupons/public").catch(() => []),
          api<Offer[]>("/ai/offers").catch(() => []),
          api<ProductList>("/products?sort=discount&page_size=20").catch(() => null),
        ]);
        if (cancelled) return;
        setCoupons(couponData);
        setOffers(offerData);
        setProducts(productData?.items ?? []);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void load();
    return () => {
      cancelled = true;
    };
  }, []);

  async function copyCode(code: string) {
    try {
      await navigator.clipboard.writeText(code);
      toast(`Coupon ${code} copied`);
    } catch {
      toast(`Use code ${code} at checkout`, "info");
    }
  }

  if (loading) return <PageLoader label="Gathering today's offers…" />;

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <div className="relative overflow-hidden rounded-4xl bg-gradient-to-br from-ink via-brand-900 to-brand-700 px-6 py-10 text-white shadow-lift sm:px-10">
        <div className="absolute -right-10 -top-10 h-64 w-64 rounded-full bg-lime/20 blur-3xl" />
        <div className="absolute bottom-0 right-20 hidden text-[150px] leading-none opacity-10 md:block">🏷️</div>
        <div className="relative max-w-2xl">
          <Badge tone="white" className="mb-3">
            <Sparkles className="h-3 w-3" /> Savings of the day
          </Badge>
          <h1 className="text-3xl font-extrabold tracking-tight sm:text-5xl">
            Fresh deals, zero compromise.
          </h1>
          <p className="mt-3 max-w-lg text-sm text-white/75 sm:text-base">
            Coupons on your basket, lower prices on seasonal produce, and AI-surfaced offers
            based on what you buy. Copy a code and apply it at checkout.
          </p>
          <div className="mt-5 flex flex-wrap gap-2">
            <Link href="/category/all">
              <Button variant="secondary" className="bg-white text-ink hover:bg-white/90">
                Shop the sale <ArrowRight className="h-4 w-4" />
              </Button>
            </Link>
            <Link href="/search">
              <Button variant="ghost" className="text-white hover:bg-white/10">
                Find an item
              </Button>
            </Link>
          </div>
        </div>
      </div>

      {coupons.length > 0 ? (
        <section className="mt-10">
          <SectionHeading
            eyebrow="Coupon codes"
            title="Apply at checkout"
            description="Tap a code to copy it. Minimum order values apply."
          />
          <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {coupons.map((coupon) => (
              <button
                key={coupon.code}
                type="button"
                onClick={() => void copyCode(coupon.code)}
                className="group relative overflow-hidden rounded-3xl border border-dashed border-brand-300 bg-white p-5 text-left shadow-sm transition hover:-translate-y-1 hover:shadow-card"
              >
                <span className="absolute -left-3 top-1/2 h-6 w-6 -translate-y-1/2 rounded-full bg-cream" />
                <span className="absolute -right-3 top-1/2 h-6 w-6 -translate-y-1/2 rounded-full bg-cream" />
                <div className="flex items-center justify-between">
                  <Badge tone="brand">
                    <BadgePercent className="h-3 w-3" />
                    {coupon.discount_type === "percent" ? `${coupon.value}% off` : `${formatINR(coupon.value)} off`}
                  </Badge>
                  <Copy className="h-4 w-4 text-slate-300 transition group-hover:text-brand-600" />
                </div>
                <p className="mt-3 text-lg font-extrabold tracking-wide text-ink">{coupon.code}</p>
                <p className="mt-1 text-xs leading-relaxed text-slate-500">{coupon.description}</p>
                <p className="mt-2 text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                  Min. order {formatINR(coupon.min_order_paise)}
                </p>
              </button>
            ))}
          </div>
        </section>
      ) : null}

      {offers.length > 0 ? (
        <section className="mt-10">
          <SectionHeading eyebrow="AI offers" title="Picked for your basket" />
          <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {offers.map((offer) => (
              <div key={`${offer.title}-${offer.code}`} className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
                <div className="flex items-center justify-between">
                  <Badge tone={offer.kind === "coupon" ? "brand" : "amber"}>
                    <Tag className="h-3 w-3" /> {offer.discount_label}
                  </Badge>
                  {offer.code ? (
                    <button
                      type="button"
                      onClick={() => void copyCode(offer.code!)}
                      className="text-xs font-bold text-brand-700 hover:underline"
                    >
                      {offer.code}
                    </button>
                  ) : null}
                </div>
                <h3 className="mt-3 text-base font-bold text-ink">{offer.title}</h3>
                <p className="mt-1 text-sm text-slate-500">{offer.message}</p>
                {offer.min_order_paise > 0 ? (
                  <p className="mt-2 text-[11px] text-slate-400">On orders above {formatINR(offer.min_order_paise)}</p>
                ) : null}
              </div>
            ))}
          </div>
        </section>
      ) : null}

      <section className="mt-10">
        <SectionHeading
          eyebrow="Biggest discounts"
          title="Best value on the shelf"
          action={
            <Link href="/category/all?sort=discount" className="inline-flex items-center gap-1 text-sm font-semibold text-brand-700">
              See all <ArrowRight className="h-4 w-4" />
            </Link>
          }
        />
        <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
          {products.map((product, index) => (
            <ProductCard key={product.id} product={product} index={index} />
          ))}
        </div>
      </section>
    </div>
  );
}
