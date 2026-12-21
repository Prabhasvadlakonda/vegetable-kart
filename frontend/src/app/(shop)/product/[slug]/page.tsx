"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  BadgeCheck,
  ChevronRight,
  Clock3,
  Leaf,
  Minus,
  Plus,
  RefreshCcw,
  ShieldCheck,
  ShoppingBag,
  Star,
  Thermometer,
  Truck,
} from "lucide-react";

import { Sparkline, Stars } from "@/components/charts";
import { ProductCard } from "@/components/product-card";
import { useAuth, useCart, useLocation, useToast } from "@/components/providers";
import { QtyStepper } from "@/components/qty-stepper";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { SectionHeading } from "@/components/ui/card";
import { Input, Textarea } from "@/components/ui/input";
import { PageLoader } from "@/components/ui/states";
import { api, imageUrl } from "@/lib/api";
import { RECENT_KEY, SESSION_KEY } from "@/lib/constants";
import { cn, discountPercent, formatDate, formatINR } from "@/lib/format";
import type { PriceTrend, Product, ProductList, Review } from "@/lib/types";

export default function ProductPage() {
  const params = useParams<{ slug: string }>();
  const slug = params.slug;
  const { cart, addToCart, updateQuantity } = useCart();
  const { user } = useAuth();
  const { serviceability, pincode } = useLocation();
  const { toast } = useToast();

  const [product, setProduct] = useState<Product | null>(null);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [trend, setTrend] = useState<PriceTrend | null>(null);
  const [similar, setSimilar] = useState<Product[]>([]);
  const [quantity, setQuantity] = useState(1);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setNotFound(false);

    function sessionKey() {
      let key = "";
      try {
        key = window.localStorage.getItem(SESSION_KEY) ?? "";
        if (!key) {
          key = crypto.randomUUID();
          window.localStorage.setItem(SESSION_KEY, key);
        }
      } catch {
        key = crypto.randomUUID();
      }
      return key;
    }

    async function load() {
      try {
        const data = await api<Product>(`/products/${slug}`, {
          headers: { "X-Session-Key": sessionKey() },
        });
        if (cancelled) return;
        setProduct(data);
        setLoading(false);

        const [reviewData, trendData, similarData] = await Promise.all([
          api<Review[]>(`/products/${slug}/reviews`).catch(() => []),
          api<PriceTrend>(`/ai/price-trends/${data.id}`).catch(() => null),
          api<ProductList>(`/products?category=${data.category?.slug ?? ""}&page_size=12`).catch(() => null),
        ]);
        if (cancelled) return;
        setReviews(reviewData);
        setTrend(trendData);
        setSimilar((similarData?.items ?? []).filter((item) => item.id !== data.id).slice(0, 5));

        try {
          const raw = window.localStorage.getItem(RECENT_KEY);
          const list = raw ? (JSON.parse(raw) as Product[]) : [];
          const deduped = [data, ...list.filter((item) => item.id !== data.id)].slice(0, 12);
          window.localStorage.setItem(RECENT_KEY, JSON.stringify(deduped));
        } catch {
          /* ignore */
        }
      } catch {
        if (!cancelled) {
          setLoading(false);
          setNotFound(true);
        }
      }
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, [slug]);

  async function submitReview(event: React.FormEvent) {
    event.preventDefault();
    if (!product) return;
    setSubmitting(true);
    try {
      const review = await api<Review>(`/products/${product.slug}/reviews`, {
        method: "POST",
        body: { rating, comment: comment || null },
      });
      setReviews((prev) => [review, ...prev.filter((item) => item.id !== review.id)]);
      setComment("");
      toast("Thanks! Your review is live.");
    } catch (error) {
      toast(error instanceof Error ? error.message : "Could not submit review", "error");
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) return <PageLoader label="Bringing it fresh from the hub…" />;

  if (notFound || !product) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-24 text-center">
        <h1 className="text-2xl font-bold text-ink">We couldn&apos;t find that item</h1>
        <p className="mt-2 text-sm text-slate-500">It may have sold out or been removed from the catalogue.</p>
        <Link href="/category/all">
          <Button className="mt-6">Browse all products</Button>
        </Link>
      </div>
    );
  }

  const cartItem = cart.items.find((item) => item.product.id === product.id);
  const discount = product.discount_percent || discountPercent(product.price_paise, product.mrp_paise);

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-8">
      <nav className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
        <Link href="/" className="hover:text-brand-700">Home</Link>
        <ChevronRight className="h-3 w-3" />
        <Link href="/category/all" className="hover:text-brand-700">Shop</Link>
        {product.category ? (
          <>
            <ChevronRight className="h-3 w-3" />
            <Link href={`/category/${product.category.slug}`} className="hover:text-brand-700">
              {product.category.name}
            </Link>
          </>
        ) : null}
        <ChevronRight className="h-3 w-3" />
        <span className="font-medium text-ink">{product.name}</span>
      </nav>

      <div className="mt-5 grid gap-8 lg:grid-cols-[0.95fr_1.05fr]">
        {/* Image */}
        <div className="lg:sticky lg:top-40 lg:self-start">
          <div className="relative overflow-hidden rounded-4xl border border-slate-200 bg-brand-50 shadow-card">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={imageUrl(product.image_url)} alt={product.name} className="aspect-square w-full object-cover" />
            <div className="absolute left-4 top-4 flex flex-col gap-2">
              {discount > 0 ? <Badge tone="rose">-{discount}% today</Badge> : null}
              {product.is_organic ? <Badge tone="brand">Certified organic</Badge> : null}
              {product.is_bestseller ? <Badge tone="amber">Bestseller</Badge> : null}
            </div>
            <div className="absolute bottom-4 left-4 right-4 flex items-center justify-between gap-2 rounded-2xl bg-white/90 px-3.5 py-2.5 backdrop-blur">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-ink">
                <Leaf className="h-3.5 w-3.5 text-brand-600" /> {product.freshness_note}
              </span>
              <span className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500">
                <Thermometer className="h-3.5 w-3.5 text-brand-600" /> {product.shelf_life_days} day shelf life
              </span>
            </div>
          </div>
          <div className="mt-3 grid grid-cols-3 gap-2 text-center text-[11px] font-medium text-slate-500">
            <span className="rounded-xl bg-white px-2 py-2 ring-1 ring-slate-200">Hygienically packed</span>
            <span className="rounded-xl bg-white px-2 py-2 ring-1 ring-slate-200">Farm sourced</span>
            <span className="rounded-xl bg-white px-2 py-2 ring-1 ring-slate-200">Freshness promise</span>
          </div>
        </div>

        {/* Details */}
        <div>
          {product.category ? (
            <Link
              href={`/category/${product.category.slug}`}
              className="inline-flex items-center gap-1 rounded-full bg-brand-50 px-3 py-1 text-xs font-bold text-brand-700"
            >
              {product.category.icon} {product.category.name}
            </Link>
          ) : null}
          <h1 className="mt-3 text-3xl font-extrabold tracking-tight text-ink sm:text-4xl">{product.name}</h1>

          <div className="mt-2 flex flex-wrap items-center gap-3 text-sm">
            <span className="inline-flex items-center gap-1.5">
              <Stars rating={product.rating_avg} />
              <span className="font-bold text-ink">{product.rating_avg.toFixed(1)}</span>
              <span className="text-slate-400">({product.rating_count} reviews)</span>
            </span>
            <span className="text-slate-300">·</span>
            <span className="font-medium text-slate-500">{product.unit}</span>
          </div>

          <div className="mt-5 flex flex-wrap items-end gap-3">
            <span className="text-4xl font-extrabold tracking-tight text-ink">
              {formatINR(product.price_paise)}
            </span>
            {product.mrp_paise > product.price_paise ? (
              <>
                <span className="pb-1 text-lg text-slate-400 line-through">{formatINR(product.mrp_paise)}</span>
                <Badge tone="brand" className="mb-1.5">You save {formatINR(product.mrp_paise - product.price_paise)}</Badge>
              </>
            ) : null}
          </div>
          <p className="mt-1 text-xs text-slate-400">Inclusive of all taxes · Price per {product.unit}</p>

          <div className="mt-5 flex flex-wrap items-center gap-3 rounded-2xl border border-brand-100 bg-brand-50/60 px-4 py-3">
            <span className={cn("inline-flex items-center gap-1.5 text-sm font-semibold", product.in_stock ? "text-brand-800" : "text-rose-600")}>
              <BadgeCheck className="h-4 w-4" />
              {product.in_stock ? `In stock · ${product.available_quantity} available` : "Currently out of stock"}
            </span>
            <span className="text-slate-300">|</span>
            <span className="inline-flex items-center gap-1.5 text-sm text-slate-600">
              <Truck className="h-4 w-4 text-brand-600" />
              {serviceability?.serviceable ? `${serviceability.eta_minutes ?? 12} min to ${pincode}` : "Check delivery pincode"}
            </span>
          </div>

          <div className="mt-6 flex flex-wrap items-center gap-3">
            {cartItem ? (
              <div className="flex items-center gap-3">
                <QtyStepper
                  value={cartItem.quantity}
                  onChange={(next) => void updateQuantity(cartItem.id, next)}
                />
                <span className="text-sm font-semibold text-slate-500">
                  {formatINR(cartItem.lineTotalPaise)} in basket
                </span>
              </div>
            ) : (
              <>
                <div className="inline-flex items-center rounded-full border border-slate-200 bg-white p-1">
                  <button
                    type="button"
                    aria-label="Decrease"
                    onClick={() => setQuantity((value) => Math.max(1, value - 1))}
                    className="grid h-9 w-9 place-items-center rounded-full text-slate-500 hover:bg-slate-100"
                  >
                    <Minus className="h-4 w-4" />
                  </button>
                  <span className="min-w-9 text-center font-bold tabular-nums">{quantity}</span>
                  <button
                    type="button"
                    aria-label="Increase"
                    onClick={() => setQuantity((value) => Math.min(20, value + 1))}
                    className="grid h-9 w-9 place-items-center rounded-full text-slate-500 hover:bg-slate-100"
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                </div>
                <Button
                  size="lg"
                  disabled={!product.in_stock}
                  onClick={() => void addToCart(product, quantity)}
                  className="shadow-lift"
                >
                  <ShoppingBag className="h-4 w-4" /> Add to basket
                </Button>
              </>
            )}
          </div>

          <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[
              { icon: <Clock3 className="h-4 w-4" />, label: "Same-day dispatch" },
              { icon: <ShieldCheck className="h-4 w-4" />, label: "Quality checked" },
              { icon: <RefreshCcw className="h-4 w-4" />, label: "Easy replacement" },
              { icon: <Leaf className="h-4 w-4" />, label: "Farm fresh" },
            ].map((item) => (
              <div key={item.label} className="flex flex-col items-center gap-1.5 rounded-2xl bg-white px-2 py-3 text-center ring-1 ring-slate-200">
                <span className="text-brand-600">{item.icon}</span>
                <span className="text-[11px] font-semibold text-slate-600">{item.label}</span>
              </div>
            ))}
          </div>

          <div className="mt-6 rounded-2xl border border-slate-200 bg-white p-5">
            <h2 className="text-sm font-bold uppercase tracking-wide text-slate-500">About this item</h2>
            <p className="mt-2 text-sm leading-relaxed text-slate-600">
              {product.description ??
                `Fresh ${product.name.toLowerCase()}, handpicked from trusted farms around Hyderabad. Sorted and packed the same morning for maximum freshness.`}
            </p>
            <div className="mt-4 grid gap-2 text-sm text-slate-600 sm:grid-cols-2">
              <p><span className="font-semibold text-ink">Net quantity:</span> {product.unit}</p>
              <p><span className="font-semibold text-ink">Shelf life:</span> {product.shelf_life_days} days</p>
              <p><span className="font-semibold text-ink">Storage:</span> Refrigerate after delivery</p>
              <p><span className="font-semibold text-ink">Source:</span> Local Hyderabad farms</p>
            </div>
          </div>
        </div>
      </div>

      {/* Price trend */}
      {trend && trend.points.length > 1 ? (
        <section className="mt-12 rounded-4xl border border-slate-200 bg-white p-6 shadow-card sm:p-8">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <Badge tone="sky" className="mb-2">AI price insight</Badge>
              <h2 className="text-xl font-bold text-ink">Price trend</h2>
              <p className="mt-1 text-sm text-slate-500">{trend.insight}</p>
            </div>
            <div className="flex gap-3">
              <div className="rounded-2xl bg-slate-50 px-4 py-2 text-center">
                <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">7-day</p>
                <p className={cn("text-sm font-bold", trend.change_7d_pct <= 0 ? "text-brand-700" : "text-rose-600")}>
                  {trend.change_7d_pct > 0 ? "+" : ""}{trend.change_7d_pct.toFixed(1)}%
                </p>
              </div>
              <div className="rounded-2xl bg-slate-50 px-4 py-2 text-center">
                <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">30-day</p>
                <p className={cn("text-sm font-bold", trend.change_30d_pct <= 0 ? "text-brand-700" : "text-rose-600")}>
                  {trend.change_30d_pct > 0 ? "+" : ""}{trend.change_30d_pct.toFixed(1)}%
                </p>
              </div>
            </div>
          </div>
          <div className="mt-5">
            <Sparkline values={trend.points.map((point) => point.price_paise)} height={90} tone={trend.change_7d_pct > 0 ? "amber" : "brand"} />
            <div className="mt-2 flex justify-between text-[10px] text-slate-400">
              <span>{formatDate(trend.points[0]?.date)}</span>
              <span>{formatDate(trend.points[trend.points.length - 1]?.date)}</span>
            </div>
          </div>
        </section>
      ) : null}

      {/* Reviews */}
      <section className="mt-12 grid gap-6 lg:grid-cols-[1fr_1.1fr]">
        <div className="rounded-4xl border border-slate-200 bg-white p-6 shadow-card sm:p-8">
          <h2 className="text-xl font-bold text-ink">Customer reviews</h2>
          <div className="mt-3 flex items-end gap-4">
            <span className="text-5xl font-extrabold tracking-tight text-ink">{product.rating_avg.toFixed(1)}</span>
            <div className="pb-1">
              <Stars rating={product.rating_avg} className="[&_svg]:h-4 [&_svg]:w-4" />
              <p className="mt-1 text-xs text-slate-500">{product.rating_count} verified ratings</p>
            </div>
          </div>

          {user?.role === "customer" ? (
            <form onSubmit={submitReview} className="mt-5 space-y-3 border-t border-slate-100 pt-5">
              <div>
                <p className="field-label">Your rating</p>
                <div className="flex gap-1">
                  {[1, 2, 3, 4, 5].map((value) => (
                    <button
                      key={value}
                      type="button"
                      onClick={() => setRating(value)}
                      aria-label={`${value} stars`}
                      className="rounded-md p-0.5"
                    >
                      <Star
                        className={cn(
                          "h-6 w-6 transition",
                          value <= rating ? "fill-amber-400 text-amber-400" : "fill-slate-100 text-slate-300",
                        )}
                      />
                    </button>
                  ))}
                </div>
              </div>
              <Textarea
                value={comment}
                onChange={(event) => setComment(event.target.value)}
                placeholder="How was the freshness and quality?"
                maxLength={600}
              />
              <Button type="submit" loading={submitting} size="sm">
                Post review
              </Button>
              <p className="text-[11px] text-slate-400">Reviews are enabled after a delivered order.</p>
            </form>
          ) : (
            <div className="mt-5 rounded-2xl bg-slate-50 p-4 text-sm text-slate-500">
              <Link href="/login" className="font-semibold text-brand-700 hover:underline">Sign in</Link> to review this product after delivery.
            </div>
          )}
        </div>

        <div className="space-y-3">
          {reviews.length === 0 ? (
            <div className="rounded-3xl border border-dashed border-slate-200 bg-white p-8 text-center text-sm text-slate-500">
              No reviews yet. Be the first to share your experience.
            </div>
          ) : (
            reviews.slice(0, 6).map((review) => (
              <div key={review.id} className="rounded-3xl border border-slate-200 bg-white p-4 shadow-sm">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <span className="grid h-8 w-8 place-items-center rounded-full bg-brand-100 text-xs font-bold text-brand-700">
                      {review.user_name.slice(0, 1).toUpperCase()}
                    </span>
                    <div>
                      <p className="text-sm font-semibold text-ink">{review.user_name}</p>
                      <p className="text-[10px] text-slate-400">{formatDate(review.created_at)}</p>
                    </div>
                  </div>
                  <Stars rating={review.rating} />
                </div>
                {review.comment ? <p className="mt-2.5 text-sm leading-relaxed text-slate-600">{review.comment}</p> : null}
              </div>
            ))
          )}
        </div>
      </section>

      {similar.length > 0 ? (
        <section className="mt-14">
          <SectionHeading eyebrow="You may also like" title="More from this aisle" />
          <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {similar.map((item, index) => (
              <ProductCard key={item.id} product={item} index={index} compact />
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}
