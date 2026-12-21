"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  BadgePercent,
  Check,
  Info,
  Leaf,
  ShoppingBag,
  Tag,
  Trash2,
  Truck,
} from "lucide-react";

import { useAuth, useCart, useToast } from "@/components/providers";
import { QtyStepper } from "@/components/qty-stepper";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/states";
import { api, imageUrl } from "@/lib/api";
import { cn, formatINR } from "@/lib/format";
import type { CouponValidation, PublicCoupon } from "@/lib/types";

export default function CartPage() {
  const { cart, updateQuantity, removeItem, clearCart } = useCart();
  const { user } = useAuth();
  const { toast } = useToast();
  const router = useRouter();

  const [coupons, setCoupons] = useState<PublicCoupon[]>([]);
  const [code, setCode] = useState("");
  const [applied, setApplied] = useState<CouponValidation | null>(null);
  const [checking, setChecking] = useState(false);

  useEffect(() => {
    api<PublicCoupon[]>("/coupons/public").then(setCoupons).catch(() => setCoupons([]));
  }, []);

  useEffect(() => {
    if (!applied) return;
    if (cart.subtotalPaise < 100) setApplied(null);
  }, [cart.subtotalPaise, applied]);

  async function applyCoupon(nextCode?: string) {
    const value = (nextCode ?? code).trim();
    if (!value) return;
    if (user?.role !== "customer") {
      toast("Sign in to apply a coupon", "info");
      return;
    }
    setChecking(true);
    try {
      const result = await api<CouponValidation>("/coupons/validate", {
        method: "POST",
        body: { code: value },
      });
      setApplied(result);
      setCode(result.code);
      toast(result.message, result.valid ? "success" : "error");
    } catch (error) {
      toast(error instanceof Error ? error.message : "Could not validate coupon", "error");
    } finally {
      setChecking(false);
    }
  }

  function proceed() {
    if (user?.role === "customer") {
      router.push("/checkout");
      return;
    }
    if (user) {
      toast("Switch to a customer account to place an order", "error");
      return;
    }
    router.push("/login?next=/checkout");
  }

  const discount = applied?.valid ? applied.discount_paise : 0;
  const totalAfterDiscount = Math.max(0, cart.subtotalPaise - discount) + cart.deliveryFeePaise + cart.packagingFeePaise;
  const progress = Math.min(100, Math.round((cart.subtotalPaise / cart.freeDeliveryThresholdPaise) * 100));

  if (cart.items.length === 0) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-14 sm:px-6">
        <EmptyState
          icon={<ShoppingBag className="h-10 w-10" />}
          title="Your basket is waiting to be filled"
          description="Fresh vegetables, fruits and everyday groceries — all delivered in minutes."
          action={
            <Link href="/category/all">
              <Button>Start shopping</Button>
            </Link>
          }
        />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-brand-600">Your basket</p>
          <h1 className="mt-1 text-3xl font-extrabold tracking-tight text-ink">
            {cart.itemCount} item{cart.itemCount === 1 ? "" : "s"}, ready to go
          </h1>
        </div>
        <button
          type="button"
          onClick={() => void clearCart()}
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-400 transition hover:text-rose-500"
        >
          <Trash2 className="h-3.5 w-3.5" /> Clear basket
        </button>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1.5fr_0.9fr]">
        <div className="space-y-3">
          <div className="rounded-3xl border border-brand-100 bg-brand-50/60 p-4">
            <div className="flex items-center justify-between gap-3 text-xs font-semibold">
              <span className="inline-flex items-center gap-1.5 text-brand-800">
                <Truck className="h-4 w-4" />
                {cart.freeDeliveryRemainingPaise > 0
                  ? `Add ${formatINR(cart.freeDeliveryRemainingPaise)} more for free delivery`
                  : "Free delivery unlocked"}
              </span>
              <span className="text-brand-700">{progress}%</span>
            </div>
            <div className="mt-2 h-2 overflow-hidden rounded-full bg-white">
              <div
                className="h-full rounded-full bg-gradient-to-r from-brand-500 to-lime transition-all duration-500"
                style={{ width: `${progress}%` }}
              />
            </div>
          </div>

          {cart.items.map((item) => (
            <div
              key={item.id}
              className="flex gap-3 rounded-3xl border border-slate-200/70 bg-white p-3 shadow-sm sm:gap-4 sm:p-4"
            >
              <Link href={`/product/${item.product.slug}`} className="shrink-0">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={imageUrl(item.product.image_url)}
                  alt={item.product.name}
                  className="h-20 w-20 rounded-2xl object-cover sm:h-24 sm:w-24"
                />
              </Link>
              <div className="flex min-w-0 flex-1 flex-col">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <Link
                      href={`/product/${item.product.slug}`}
                      className="block truncate text-sm font-bold text-ink hover:text-brand-700 sm:text-base"
                    >
                      {item.product.name}
                    </Link>
                    <p className="mt-0.5 text-xs text-slate-500">{item.product.unit}</p>
                    <p className="mt-1 inline-flex items-center gap-1 text-[11px] font-medium text-brand-600">
                      <Leaf className="h-3 w-3" /> {item.product.freshness_note}
                    </p>
                  </div>
                  <button
                    type="button"
                    aria-label="Remove item"
                    onClick={() => void removeItem(item.id)}
                    className="rounded-xl p-1.5 text-slate-400 transition hover:bg-rose-50 hover:text-rose-500"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
                <div className="mt-auto flex flex-wrap items-end justify-between gap-2 pt-3">
                  <div>
                    <p className="text-base font-extrabold text-ink">{formatINR(item.lineTotalPaise)}</p>
                    <p className="text-[11px] text-slate-400">
                      {formatINR(item.product.price_paise)} × {item.quantity}
                    </p>
                  </div>
                  <QtyStepper
                    value={item.quantity}
                    onChange={(next) => void updateQuantity(item.id, next)}
                  />
                </div>
              </div>
            </div>
          ))}

          <div className="rounded-3xl border border-slate-200/70 bg-white p-4 shadow-sm">
            <div className="flex items-center gap-2">
              <Tag className="h-4 w-4 text-brand-600" />
              <h2 className="text-sm font-bold text-ink">Have a coupon?</h2>
            </div>
            <div className="mt-3 flex gap-2">
              <input
                value={code}
                onChange={(event) => setCode(event.target.value.toUpperCase())}
                placeholder="Enter coupon code"
                className="h-11 flex-1 rounded-2xl border border-slate-200 px-4 text-sm uppercase outline-none focus:border-brand-400 focus:ring-4 focus:ring-brand-500/10"
              />
              <Button type="button" onClick={() => void applyCoupon()} loading={checking}>
                Apply
              </Button>
            </div>
            {applied ? (
              <div
                className={cn(
                  "mt-3 flex items-start gap-2 rounded-2xl p-3 text-xs",
                  applied.valid ? "bg-brand-50 text-brand-800" : "bg-rose-50 text-rose-700",
                )}
              >
                {applied.valid ? <Check className="mt-0.5 h-4 w-4 shrink-0" /> : <Info className="mt-0.5 h-4 w-4 shrink-0" />}
                <div>
                  <p className="font-semibold">{applied.message}</p>
                  {applied.valid ? <p className="mt-0.5">Saving {formatINR(applied.discount_paise)} on this order.</p> : null}
                </div>
              </div>
            ) : null}

            {coupons.length > 0 ? (
              <div className="mt-3 flex flex-wrap gap-2">
                {coupons.map((coupon) => (
                  <button
                    key={coupon.code}
                    type="button"
                    onClick={() => void applyCoupon(coupon.code)}
                    className="inline-flex items-center gap-1.5 rounded-full border border-dashed border-brand-300 bg-brand-50/50 px-3 py-1.5 text-[11px] font-semibold text-brand-700 transition hover:bg-brand-50"
                  >
                    <BadgePercent className="h-3 w-3" /> {coupon.code}
                  </button>
                ))}
              </div>
            ) : null}
          </div>
        </div>

        <aside className="lg:sticky lg:top-40 lg:self-start">
          <div className="rounded-3xl border border-slate-200/70 bg-white p-5 shadow-card">
            <h2 className="text-lg font-bold text-ink">Order summary</h2>
            <div className="mt-4 space-y-2.5 text-sm">
              <Row label={`Subtotal (${cart.itemCount} items)`} value={formatINR(cart.subtotalPaise)} />
              {cart.savingsPaise > 0 ? (
                <Row label="MRP savings" value={`− ${formatINR(cart.savingsPaise)}`} tone="brand" />
              ) : null}
              {discount > 0 ? (
                <Row label={`Coupon ${applied?.code}`} value={`− ${formatINR(discount)}`} tone="brand" />
              ) : null}
              <Row
                label="Delivery fee"
                value={cart.deliveryFeePaise === 0 ? "Free" : formatINR(cart.deliveryFeePaise)}
                tone={cart.deliveryFeePaise === 0 ? "brand" : undefined}
              />
              <Row label="Packaging" value={formatINR(cart.packagingFeePaise)} />
              <Row label="GST (included)" value={formatINR(cart.gstPaise)} muted />
              <div className="border-t border-slate-100 pt-3">
                <div className="flex items-center justify-between">
                  <span className="text-base font-bold text-ink">Total payable</span>
                  <span className="text-xl font-extrabold text-ink">{formatINR(totalAfterDiscount)}</span>
                </div>
                <p className="mt-1 text-[11px] text-slate-400">Inclusive of all taxes</p>
              </div>
            </div>

            <Button className="mt-5 w-full" size="lg" onClick={proceed}>
              {user?.role === "customer" ? "Proceed to checkout" : "Sign in to checkout"}
              <ArrowRight className="h-4 w-4" />
            </Button>
            <Link
              href="/category/all"
              className="mt-3 block text-center text-xs font-semibold text-slate-500 hover:text-brand-700"
            >
              Continue shopping
            </Link>

            <div className="mt-5 space-y-2 border-t border-slate-100 pt-4 text-[11px] text-slate-500">
              <p className="flex items-center gap-1.5"><Check className="h-3.5 w-3.5 text-brand-600" /> Freshness guarantee on every item</p>
              <p className="flex items-center gap-1.5"><Check className="h-3.5 w-3.5 text-brand-600" /> OTP-verified handover</p>
              <p className="flex items-center gap-1.5"><Check className="h-3.5 w-3.5 text-brand-600" /> Secure UPI, cards or cash</p>
            </div>
          </div>

          {applied?.valid ? (
            <div className="mt-3 flex items-center gap-2 rounded-2xl bg-brand-600 px-4 py-3 text-xs font-semibold text-white">
              <Badge tone="white">Saved {formatINR(applied.discount_paise)}</Badge>
              Coupon applied — it will be verified again at checkout.
            </div>
          ) : null}
        </aside>
      </div>
    </div>
  );
}

function Row({
  label,
  value,
  tone,
  muted,
}: {
  label: string;
  value: string;
  tone?: "brand";
  muted?: boolean;
}) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className={cn("text-slate-500", muted && "text-slate-400")}>{label}</span>
      <span
        className={cn(
          "font-semibold",
          tone === "brand" ? "text-brand-700" : muted ? "text-slate-400" : "text-ink",
        )}
      >
        {value}
      </span>
    </div>
  );
}
