"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowRight, Search, Sparkles, X } from "lucide-react";

import { ProductCard } from "@/components/product-card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { PageLoader } from "@/components/ui/states";
import { api } from "@/lib/api";
import type { Product, ProductList, SmartSearch } from "@/lib/types";

export default function SearchPage() {
  return (
    <Suspense fallback={<PageLoader />}>
      <SearchInner />
    </Suspense>
  );
}

function SearchInner() {
  const searchParams = useSearchParams();
  const router = useRouter();
  const query = searchParams.get("q") ?? "";
  const [input, setInput] = useState(query);
  const [products, setProducts] = useState<Product[]>([]);
  const [suggestions, setSuggestions] = useState<string[]>([]);
  const [corrected, setCorrected] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setInput(query);
  }, [query]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setCorrected(null);

    async function load() {
      try {
        if (query.trim().length >= 2) {
          const result = await api<SmartSearch>(`/ai/search?q=${encodeURIComponent(query.trim())}`);
          if (cancelled) return;
          setProducts(result.products);
          setSuggestions(result.suggestions);
          setCorrected(result.corrected_query && result.corrected_query !== query.trim() ? result.corrected_query : null);
        } else {
          const result = await api<ProductList>("/products?page_size=20&sort=popular");
          if (cancelled) return;
          setProducts(result.items);
          setSuggestions([]);
        }
      } catch {
        if (!cancelled) {
          setProducts([]);
          setSuggestions([]);
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, [query]);

  function submit(event: React.FormEvent) {
    event.preventDefault();
    const trimmed = input.trim();
    if (trimmed.length < 2) return;
    router.push(`/search?q=${encodeURIComponent(trimmed)}`);
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <div className="mx-auto max-w-3xl text-center">
        <Badge tone="brand" className="mb-3">
          <Sparkles className="h-3 w-3" /> Smart search
        </Badge>
        <h1 className="text-3xl font-extrabold tracking-tight text-ink sm:text-4xl">
          {query ? <>Results for “{query}”</> : "What are you cooking today?"}
        </h1>
        <p className="mt-2 text-sm text-slate-500">
          Search in English, Hindi or Telugu — our AI understands “aloo”, “tamatar” and more.
        </p>

        <form onSubmit={submit} className="relative mt-5">
          <Search className="pointer-events-none absolute left-5 top-1/2 h-5 w-5 -translate-y-1/2 text-slate-400" />
          <input
            value={input}
            onChange={(event) => setInput(event.target.value)}
            placeholder="Try “aloo”, “palak” or “milk”"
            className="h-14 w-full rounded-full border border-slate-200 bg-white pl-13 pr-32 text-sm shadow-card outline-none focus:border-brand-400 focus:ring-4 focus:ring-brand-500/10"
            style={{ paddingLeft: "3.25rem" }}
          />
          {input ? (
            <button
              type="button"
              onClick={() => setInput("")}
              aria-label="Clear"
              className="absolute right-24 top-1/2 -translate-y-1/2 rounded-full p-1.5 text-slate-400 hover:bg-slate-100"
            >
              <X className="h-4 w-4" />
            </button>
          ) : null}
          <Button type="submit" className="absolute right-2 top-1/2 -translate-y-1/2">
            Search
          </Button>
        </form>

        {corrected ? (
          <p className="mt-3 text-sm text-slate-500">
            Showing results for <span className="font-semibold text-brand-700">{corrected}</span>
          </p>
        ) : null}

        {suggestions.length > 0 ? (
          <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
            <span className="text-xs font-semibold text-slate-400">Try:</span>
            {suggestions.slice(0, 8).map((suggestion) => (
              <Link
                key={suggestion}
                href={`/search?q=${encodeURIComponent(suggestion)}`}
                className="rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 transition hover:border-brand-300 hover:text-brand-700"
              >
                {suggestion}
              </Link>
            ))}
          </div>
        ) : null}
      </div>

      <div className="mt-10">
        <div className="flex items-end justify-between gap-3">
          <div>
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-brand-600">
              {query ? "Matching products" : "Popular right now"}
            </p>
            <h2 className="mt-1 text-xl font-bold text-ink">
              {loading ? "Searching…" : `${products.length} item${products.length === 1 ? "" : "s"} found`}
            </h2>
          </div>
          <Link href="/category/all" className="inline-flex items-center gap-1 text-sm font-semibold text-brand-700">
            Browse all <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        {loading ? (
          <PageLoader label="Finding the freshest matches…" />
        ) : products.length > 0 ? (
          <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
            {products.map((product, index) => (
              <ProductCard key={product.id} product={product} index={index} />
            ))}
          </div>
        ) : (
          <div className="mt-6 rounded-3xl border border-dashed border-slate-200 bg-white p-14 text-center">
            <p className="text-4xl">🔍</p>
            <h2 className="mt-3 text-lg font-bold text-ink">No matches for “{query}”</h2>
            <p className="mt-1 text-sm text-slate-500">
              Try a simpler word, or browse a category instead.
            </p>
            <div className="mt-5 flex flex-wrap justify-center gap-2">
              {["potato", "tomato", "spinach", "milk", "apple"].map((term) => (
                <Link
                  key={term}
                  href={`/search?q=${term}`}
                  className="rounded-full border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 hover:border-brand-300 hover:text-brand-700"
                >
                  {term}
                </Link>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
