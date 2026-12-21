"use client";

import { useEffect } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, ShoppingBag, Trash2, X } from "lucide-react";

import { useAuth, useCart } from "@/components/providers";
import { QtyStepper } from "@/components/qty-stepper";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/states";
import { imageUrl } from "@/lib/api";
import { formatINR } from "@/lib/format";

export function CartDrawer() {
  const { cart, cartOpen, closeCart, updateQuantity, removeItem } = useCart();
  const { user } = useAuth();

  useEffect(() => {
    if (!cartOpen) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previous;
    };
  }, [cartOpen]);

  const progress = Math.min(
    100,
    Math.round((cart.subtotalPaise / cart.freeDeliveryThresholdPaise) * 100),
  );

  return (
    <AnimatePresence>
      {cartOpen ? (
        <div className="fixed inset-0 z-[85]">
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={closeCart}
            className="absolute inset-0 bg-ink/45 backdrop-blur-sm"
          />
          <motion.aside
            initial={{ x: "100%" }}
            animate={{ x: 0 }}
            exit={{ x: "100%" }}
            transition={{ type: "spring", stiffness: 300, damping: 32 }}
            className="absolute inset-y-0 right-0 flex w-full max-w-md flex-col bg-cream shadow-soft"
          >
            <div className="flex items-center justify-between border-b border-slate-200 bg-white px-5 py-4">
              <div className="flex items-center gap-2">
                <ShoppingBag className="h-5 w-5 text-brand-600" />
                <h2 className="text-lg font-bold text-ink">Your basket</h2>
                <span className="rounded-full bg-brand-100 px-2 py-0.5 text-xs font-bold text-brand-700">
                  {cart.itemCount}
                </span>
              </div>
              <button
                type="button"
                onClick={closeCart}
                aria-label="Close cart"
                className="rounded-full p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {cart.items.length > 0 ? (
              <div className="border-b border-slate-200 bg-white px-5 py-3">
                <p className="text-xs font-medium text-slate-600">
                  {cart.freeDeliveryRemainingPaise > 0
                    ? `Add ${formatINR(cart.freeDeliveryRemainingPaise)} more for free delivery`
                    : "You've unlocked free delivery 🎉"}
                </p>
                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-100">
                  <motion.div
                    className="h-full rounded-full bg-gradient-to-r from-brand-500 to-lime"
                    initial={{ width: 0 }}
                    animate={{ width: `${progress}%` }}
                  />
                </div>
              </div>
            ) : null}

            <div className="flex-1 overflow-y-auto px-5 py-4">
              {cart.items.length === 0 ? (
                <EmptyState
                  icon={<ShoppingBag className="h-9 w-9" />}
                  title="Your basket is empty"
                  description="Add fresh vegetables, fruits or daily essentials to get started."
                  action={
                    <Link href="/category/all" onClick={closeCart}>
                      <Button>Start shopping</Button>
                    </Link>
                  }
                />
              ) : (
                <ul className="space-y-3">
                  {cart.items.map((item) => (
                    <li
                      key={item.id}
                      className="flex gap-3 rounded-2xl border border-slate-200/70 bg-white p-3"
                    >
                      <Link href={`/product/${item.product.slug}`} onClick={closeCart}>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={imageUrl(item.product.image_url)}
                          alt={item.product.name}
                          className="h-16 w-16 rounded-xl object-cover"
                        />
                      </Link>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-ink">
                              {item.product.name}
                            </p>
                            <p className="text-xs text-slate-500">{item.product.unit}</p>
                          </div>
                          <button
                            type="button"
                            aria-label="Remove item"
                            onClick={() => void removeItem(item.id)}
                            className="rounded-lg p-1 text-slate-400 transition hover:bg-rose-50 hover:text-rose-500"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                        <div className="mt-2 flex items-center justify-between gap-2">
                          <span className="text-sm font-bold text-ink">
                            {formatINR(item.lineTotalPaise)}
                          </span>
                          <QtyStepper
                            value={item.quantity}
                            size="sm"
                            onChange={(next) => void updateQuantity(item.id, next)}
                          />
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            {cart.items.length > 0 ? (
              <div className="border-t border-slate-200 bg-white px-5 py-4">
                <div className="space-y-1.5 text-sm">
                  <div className="flex justify-between text-slate-600">
                    <span>Subtotal</span>
                    <span className="font-semibold text-ink">{formatINR(cart.subtotalPaise)}</span>
                  </div>
                  <div className="flex justify-between text-slate-600">
                    <span>Delivery</span>
                    <span className="font-semibold text-ink">
                      {cart.deliveryFeePaise === 0 ? "Free" : formatINR(cart.deliveryFeePaise)}
                    </span>
                  </div>
                  <div className="flex justify-between text-slate-600">
                    <span>Packaging</span>
                    <span className="font-semibold text-ink">
                      {formatINR(cart.packagingFeePaise)}
                    </span>
                  </div>
                  <div className="flex justify-between border-t border-slate-100 pt-2 text-base font-bold text-ink">
                    <span>Total</span>
                    <span>{formatINR(cart.totalPaise)}</span>
                  </div>
                  <p className="text-[11px] text-slate-400">Inclusive of all taxes</p>
                </div>
                <div className="mt-4 grid grid-cols-2 gap-2">
                  <Link href="/cart" onClick={closeCart}>
                    <Button variant="secondary" className="w-full">
                      View basket
                    </Button>
                  </Link>
                  <Link href={user?.role === "customer" ? "/checkout" : "/login?next=/checkout"} onClick={closeCart}>
                    <Button className="w-full">
                      Checkout <ArrowRight className="h-4 w-4" />
                    </Button>
                  </Link>
                </div>
              </div>
            ) : null}
          </motion.aside>
        </div>
      ) : null}
    </AnimatePresence>
  );
}
