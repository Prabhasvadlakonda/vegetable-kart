"use client";

import Link from "next/link";
import { motion } from "framer-motion";
import { Plus, Star } from "lucide-react";

import { useCart } from "@/components/providers";
import { QtyStepper } from "@/components/qty-stepper";
import { Badge } from "@/components/ui/badge";
import { imageUrl } from "@/lib/api";
import { cn, discountPercent, formatINR } from "@/lib/format";
import type { Product } from "@/lib/types";

export function ProductCard({
  product,
  index = 0,
  compact = false,
}: {
  product: Product;
  index?: number;
  compact?: boolean;
}) {
  const { cart, addToCart, updateQuantity } = useCart();
  const item = cart.items.find((entry) => entry.product.id === product.id);
  const discount = product.discount_percent || discountPercent(product.price_paise, product.mrp_paise);

  return (
    <motion.article
      initial={{ opacity: 0, y: 14 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, margin: "-40px" }}
      transition={{ duration: 0.35, delay: Math.min(index * 0.03, 0.25) }}
      className={cn(
        "group relative flex flex-col overflow-hidden rounded-3xl border border-slate-200/70 bg-white p-2.5 shadow-sm transition duration-300 hover:-translate-y-1 hover:shadow-lift",
        !product.in_stock && "opacity-80",
      )}
    >
      <Link href={`/product/${product.slug}`} className="block">
        <div className="relative aspect-square overflow-hidden rounded-2xl bg-brand-50">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={imageUrl(product.image_url)}
            alt={product.name}
            loading="lazy"
            className="h-full w-full object-cover transition duration-500 group-hover:scale-[1.06]"
          />
          <div className="absolute inset-x-0 bottom-0 h-1/3 bg-gradient-to-t from-ink/20 to-transparent" />
          <div className="absolute left-2 top-2 flex flex-col gap-1.5">
            {discount > 0 ? <Badge tone="rose">-{discount}%</Badge> : null}
            {product.is_organic ? <Badge tone="brand">Organic</Badge> : null}
            {product.is_bestseller ? <Badge tone="amber">Bestseller</Badge> : null}
          </div>
          {!product.in_stock ? (
            <div className="absolute inset-0 grid place-items-center bg-white/70 backdrop-blur-[1px]">
              <span className="rounded-full bg-ink/80 px-3 py-1.5 text-xs font-semibold text-white">
                Out of stock
              </span>
            </div>
          ) : null}
        </div>
      </Link>

      <div className="flex flex-1 flex-col px-1.5 pb-1 pt-3">
        <div className="flex items-start justify-between gap-2">
          <Link href={`/product/${product.slug}`} className="min-w-0">
            <h3 className="truncate text-sm font-semibold text-ink transition group-hover:text-brand-700">
              {product.name}
            </h3>
            <p className="mt-0.5 text-xs text-slate-500">{product.unit}</p>
          </Link>
          {product.rating_count > 0 ? (
            <span className="inline-flex shrink-0 items-center gap-0.5 rounded-lg bg-brand-50 px-1.5 py-1 text-[11px] font-bold text-brand-700">
              <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
              {product.rating_avg.toFixed(1)}
            </span>
          ) : null}
        </div>

        {!compact ? (
          <p className="mt-1.5 line-clamp-1 text-[11px] font-medium text-brand-600">
            {product.freshness_note}
          </p>
        ) : null}

        <div className="mt-auto flex items-end justify-between gap-2 pt-3">
          <div className="min-w-0">
            <div className="flex flex-wrap items-baseline gap-1.5">
              <span className="text-base font-extrabold tracking-tight text-ink">
                {formatINR(product.price_paise)}
              </span>
              {product.mrp_paise > product.price_paise ? (
                <span className="text-[11px] font-medium text-slate-400 line-through">
                  {formatINR(product.mrp_paise)}
                </span>
              ) : null}
            </div>
          </div>

          {item ? (
            <QtyStepper
              value={item.quantity}
              size="sm"
              onChange={(next) => void updateQuantity(item.id, next)}
            />
          ) : (
            <button
              type="button"
              disabled={!product.in_stock}
              onClick={() => void addToCart(product)}
              className="inline-flex h-9 items-center gap-1 rounded-full bg-brand-600 px-3 text-xs font-bold text-white shadow-sm transition hover:bg-brand-700 disabled:cursor-not-allowed disabled:bg-slate-300"
            >
              <Plus className="h-3.5 w-3.5" />
              Add
            </button>
          )}
        </div>
      </div>
    </motion.article>
  );
}
