"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { ChevronRight, SlidersHorizontal } from "lucide-react";

import { ProductCard } from "@/components/product-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { PageLoader } from "@/components/ui/states";
import { api } from "@/lib/api";
import { cn } from "@/lib/format";
import type { Category, ProductList } from "@/lib/types";

const SORTS = [
  { value: "popular", label: "Popular" },
  { value: "price_low", label: "Price: low to high" },
  { value: "price_high", label: "Price: high to low" },
  { value: "rating", label: "Top rated" },
  { value: "new", label: "Newest" },
  { value: "discount", label: "Biggest discount" },
];

const PRICE_BANDS = [
  { label: "Under ₹50", min: 0, max: 5000 },
  { label: "₹50–₹100", min: 5000, max: 10000 },
  { label: "₹100–₹200", min: 10000, max: 20000 },
  { label: "₹200+", min: 20000, max: undefined },
];

export default function CategoryPage() {
  const params = useParams<{ slug: string }>();
  const slug = params.slug;
  const [categories, setCategories] = useState<Category[]>([]);
  const [data, setData] = useState<ProductList | null>(null);
  const [loading, setLoading] = useState(true);
  const [sort, setSort] = useState("popular");
  const [organic, setOrganic] = useState(false);
  const [band, setBand] = useState<number | null>(null);
  const [page, setPage] = useState(1);

  const category = useMemo(
    () => categories.find((item) => item.slug === slug) ?? null,
    [categories, slug],
  );

  useEffect(() => {
    api<Category[]>("/categories").then(setCategories).catch(() => setCategories([]));
  }, []);

  useEffect(() => {
    setPage(1);
  }, [slug, sort, organic, band]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    const search = new URLSearchParams({
      page: String(page),
      page_size: "24",
      sort,
    });
    if (slug !== "all") search.set("category", slug);
    if (organic) search.set("organic", "true");
    if (band !== null) {
      const range = PRICE_BANDS[band];
      search.set("min_price_paise", String(range.min));
      if (range.max !== undefined) search.set("max_price_paise", String(range.max));
    }

    api<ProductList>(`/products?${search.toString()}`)
      .then((result) => {
        if (!cancelled) setData(result);
      })
      .catch(() => {
        if (!cancelled) setData({ items: [], total: 0, page: 1, page_size: 24 });
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [slug, sort, organic, band, page]);

  const totalPages = data ? Math.max(1, Math.ceil(data.total / data.page_size)) : 1;
  const title = slug === "all" ? "All fresh products" : category?.name ?? "Fresh products";
  const description =
    slug === "all"
      ? "Every vegetable, fruit and grocery essential in one place — sorted by what Hyderabad loves."
      : category?.description ?? "Freshly sourced and packed the same morning.";

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-8">
      <nav className="flex items-center gap-1.5 text-xs text-slate-500">
        <Link href="/" className="hover:text-brand-700">Home</Link>
        <ChevronRight className="h-3 w-3" />
        <span className="font-medium text-ink">{title}</span>
      </nav>

      <div className="mt-4 overflow-hidden rounded-4xl bg-gradient-to-br from-brand-50 via-white to-amber-50 p-6 ring-1 ring-slate-200 sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="flex items-center gap-3">
              {category ? <span className="text-4xl">{category.icon}</span> : <span className="text-4xl">🧺</span>}
              <div>
                <h1 className="text-3xl font-extrabold tracking-tight text-ink sm:text-4xl">{title}</h1>
                <p className="mt-1 max-w-2xl text-sm text-slate-500">{description}</p>
              </div>
            </div>
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <Badge tone="brand">{data?.total ?? 0} products</Badge>
              <Badge tone="amber">Same-day freshness</Badge>
              <Badge tone="slate">Free delivery over ₹199</Badge>
            </div>
          </div>
          <div className="hidden text-right sm:block">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">Delivering fresh in</p>
            <p className="text-2xl font-extrabold text-brand-700">10–30 min</p>
          </div>
        </div>
      </div>

      <div className="mt-6 flex flex-col gap-3 rounded-3xl border border-slate-200 bg-white p-3 shadow-sm lg:flex-row lg:items-center lg:justify-between">
        <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto">
          <span className="mr-1 hidden items-center gap-1 text-xs font-semibold text-slate-400 sm:inline-flex">
            <SlidersHorizontal className="h-3.5 w-3.5" /> Filter
          </span>
          <button
            type="button"
            onClick={() => setOrganic((prev) => !prev)}
            className={cn(
              "whitespace-nowrap rounded-full border px-3 py-1.5 text-xs font-semibold transition",
              organic ? "border-brand-500 bg-brand-50 text-brand-700" : "border-slate-200 text-slate-600 hover:border-brand-300",
            )}
          >
            🌱 Organic only
          </button>
          {PRICE_BANDS.map((item, index) => (
            <button
              key={item.label}
              type="button"
              onClick={() => setBand(band === index ? null : index)}
              className={cn(
                "whitespace-nowrap rounded-full border px-3 py-1.5 text-xs font-semibold transition",
                band === index ? "border-brand-500 bg-brand-50 text-brand-700" : "border-slate-200 text-slate-600 hover:border-brand-300",
              )}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <label htmlFor="sort" className="text-xs font-semibold text-slate-500">Sort</label>
          <select
            id="sort"
            value={sort}
            onChange={(event) => setSort(event.target.value)}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-ink outline-none focus:border-brand-400"
          >
            {SORTS.map((item) => (
              <option key={item.value} value={item.value}>{item.label}</option>
            ))}
          </select>
        </div>
      </div>

      {loading ? (
        <PageLoader label="Sorting the freshest picks…" />
      ) : data && data.items.length > 0 ? (
        <>
          <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
            {data.items.map((product, index) => (
              <ProductCard key={product.id} product={product} index={index} />
            ))}
          </div>

          {totalPages > 1 ? (
            <div className="mt-8 flex items-center justify-center gap-2">
              <Button
                variant="secondary"
                size="sm"
                disabled={page <= 1}
                onClick={() => setPage((value) => Math.max(1, value - 1))}
              >
                Previous
              </Button>
              <span className="px-3 text-sm font-semibold text-slate-600">
                Page {page} of {totalPages}
              </span>
              <Button
                variant="secondary"
                size="sm"
                disabled={page >= totalPages}
                onClick={() => setPage((value) => Math.min(totalPages, value + 1))}
              >
                Next
              </Button>
            </div>
          ) : null}
        </>
      ) : (
        <div className="mt-6 rounded-3xl border border-dashed border-slate-200 bg-white p-14 text-center">
          <p className="text-4xl">🧺</p>
          <h2 className="mt-3 text-lg font-bold text-ink">Nothing matches these filters</h2>
          <p className="mt-1 text-sm text-slate-500">Try clearing the organic or price filters.</p>
          <Button
            className="mt-5"
            variant="secondary"
            onClick={() => {
              setOrganic(false);
              setBand(null);
              setSort("popular");
            }}
          >
            Clear filters
          </Button>
        </div>
      )}
    </div>
  );
}
