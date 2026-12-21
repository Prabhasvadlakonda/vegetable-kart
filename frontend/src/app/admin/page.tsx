"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  BadgePercent,
  Boxes,
  IndianRupee,
  Package,
  RefreshCw,
  ShoppingBasket,
  TrendingUp,
  Truck,
  Users,
} from "lucide-react";

import { AdminPageHeader } from "@/components/admin-shell";
import { SalesBarChart } from "@/components/charts";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { PageLoader } from "@/components/ui/states";
import { api, imageUrl } from "@/lib/api";
import { cn, formatINR, formatNumber, statusLabel, statusTone } from "@/lib/format";
import type { Metrics } from "@/lib/types";

export default function AdminDashboardPage() {
  const [metrics, setMetrics] = useState<Metrics | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (soft = false) => {
    if (soft) setRefreshing(true);
    try {
      const data = await api<Metrics>("/admin/metrics");
      setMetrics(data);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load metrics");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading) return <PageLoader label="Crunching today's numbers…" />;

  if (error || !metrics) {
    return (
      <div className="rounded-3xl border border-rose-200 bg-rose-50 p-8 text-center">
        <h2 className="text-lg font-bold text-rose-800">Could not load the dashboard</h2>
        <p className="mt-1 text-sm text-rose-700">{error}</p>
        <Button className="mt-4" onClick={() => void load()}>
          Try again
        </Button>
      </div>
    );
  }

  const sales = metrics.sales_last_7_days.map((point) => ({
    label: new Date(point.date).toLocaleDateString("en-IN", { weekday: "short" }),
    value: point.revenue_paise,
  }));

  return (
    <div>
      <AdminPageHeader
        title="Good to see you again"
        description="Live pulse of orders, revenue and stock across your Hyderabad hubs."
        action={
          <Button variant="secondary" size="sm" loading={refreshing} onClick={() => void load(true)}>
            <RefreshCw className="h-3.5 w-3.5" /> Refresh
          </Button>
        }
      />

      {/* Primary stats */}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          icon={<IndianRupee className="h-4 w-4" />}
          label="Delivered revenue"
          value={formatINR(metrics.revenue_paise)}
          hint={`${formatINR(metrics.revenue_today_paise)} today`}
          tone="brand"
        />
        <StatCard
          icon={<Package className="h-4 w-4" />}
          label="Orders today"
          value={formatNumber(metrics.orders_today)}
          hint={`${formatNumber(metrics.pending_orders)} in progress`}
          tone="sky"
        />
        <StatCard
          icon={<TrendingUp className="h-4 w-4" />}
          label="Avg. order value"
          value={formatINR(metrics.avg_order_value_paise)}
          hint={`${formatNumber(metrics.delivered_today)} delivered today`}
          tone="amber"
        />
        <StatCard
          icon={<Boxes className="h-4 w-4" />}
          label="Low stock lines"
          value={formatNumber(metrics.low_stock_count)}
          hint="Needs replenishment"
          tone={metrics.low_stock_count > 0 ? "rose" : "slate"}
          href="/admin/inventory?low=1"
        />
      </div>

      {/* Secondary strip */}
      <div className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <MiniStat icon={<Users className="h-4 w-4" />} label="Active customers" value={formatNumber(metrics.active_customers)} />
        <MiniStat icon={<Truck className="h-4 w-4" />} label="Riders available" value={formatNumber(metrics.available_partners)} />
        <MiniStat icon={<ShoppingBasket className="h-4 w-4" />} label="Live products" value={formatNumber(metrics.total_products)} />
        <MiniStat icon={<BadgePercent className="h-4 w-4" />} label="Cancellation rate" value={`${metrics.cancellation_rate.toFixed(1)}%`} />
      </div>

      <div className="mt-5 grid gap-4 lg:grid-cols-[1.4fr_1fr]">
        {/* Revenue chart */}
        <section className="rounded-3xl border border-slate-200/70 bg-white p-5 shadow-card sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-brand-600">Last 7 days</p>
              <h3 className="mt-1 text-lg font-bold text-ink">Revenue trend</h3>
            </div>
            <Link href="/admin/reports" className="inline-flex items-center gap-1 text-xs font-semibold text-brand-700 hover:underline">
              Full reports <ArrowUpRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          <div className="mt-6">
            <SalesBarChart data={sales} height={200} />
          </div>
          <div className="mt-4 grid grid-cols-3 gap-3 border-t border-slate-100 pt-4 text-center">
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Revenue</p>
              <p className="mt-0.5 text-sm font-extrabold text-ink">
                {formatINR(metrics.sales_last_7_days.reduce((sum, point) => sum + point.revenue_paise, 0))}
              </p>
            </div>
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Orders</p>
              <p className="mt-0.5 text-sm font-extrabold text-ink">
                {formatNumber(metrics.sales_last_7_days.reduce((sum, point) => sum + point.orders, 0))}
              </p>
            </div>
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Total orders</p>
              <p className="mt-0.5 text-sm font-extrabold text-ink">{formatNumber(metrics.total_orders)}</p>
            </div>
          </div>
        </section>

        {/* Top products */}
        <section className="rounded-3xl border border-slate-200/70 bg-white p-5 shadow-card sm:p-6">
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-bold text-ink">Top sellers</h3>
            <Link href="/admin/products" className="text-xs font-semibold text-brand-700 hover:underline">
              Manage
            </Link>
          </div>
          <div className="mt-4 space-y-3">
            {metrics.top_products.length === 0 ? (
              <p className="text-sm text-slate-500">No sales recorded yet.</p>
            ) : (
              metrics.top_products.map((product, index) => (
                <div key={`${product.product_id}-${product.name}`} className="flex items-center gap-3">
                  <span className="grid h-6 w-6 shrink-0 place-items-center rounded-lg bg-slate-100 text-[11px] font-bold text-slate-500">
                    {index + 1}
                  </span>
                  <span className="h-10 w-10 shrink-0 overflow-hidden rounded-xl bg-brand-50">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={imageUrl(product.image_url)} alt={product.name} className="h-full w-full object-cover" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-ink">{product.name}</p>
                    <p className="text-[11px] text-slate-500">{formatNumber(product.quantity)} units sold</p>
                  </div>
                  <span className="text-xs font-bold text-ink">{formatINR(product.revenue_paise)}</span>
                </div>
              ))
            )}
          </div>
        </section>
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-[1fr_1.3fr]">
        {/* Status breakdown */}
        <section className="rounded-3xl border border-slate-200/70 bg-white p-5 shadow-card sm:p-6">
          <h3 className="text-lg font-bold text-ink">Order pipeline</h3>
          <p className="mt-1 text-sm text-slate-500">Where every order sits right now.</p>
          <div className="mt-4 space-y-2">
            {Object.entries(metrics.status_breakdown)
              .filter(([, count]) => count > 0)
              .sort((a, b) => b[1] - a[1])
              .map(([status, count]) => (
                <div key={status} className="flex items-center justify-between gap-3">
                  <span className={cn("rounded-full px-2.5 py-1 text-[11px] font-bold ring-1 ring-inset", statusTone(status))}>
                    {statusLabel(status)}
                  </span>
                  <div className="flex flex-1 items-center gap-2">
                    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100">
                      <div
                        className="h-full rounded-full bg-brand-500"
                        style={{ width: `${Math.min(100, (count / Math.max(1, metrics.total_orders)) * 100)}%` }}
                      />
                    </div>
                    <span className="w-8 text-right text-xs font-bold text-ink">{count}</span>
                  </div>
                </div>
              ))}
          </div>
          <Link href="/admin/orders" className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-brand-700 hover:underline">
            Open order board <ArrowUpRight className="h-3.5 w-3.5" />
          </Link>
        </section>

        {/* Low stock */}
        <section className="rounded-3xl border border-slate-200/70 bg-white p-5 shadow-card sm:p-6">
          <div className="flex items-center justify-between">
            <h3 className="text-lg font-bold text-ink">Low stock alerts</h3>
            <Badge tone={metrics.low_stock.length > 0 ? "rose" : "brand"}>
              {metrics.low_stock.length} item{metrics.low_stock.length === 1 ? "" : "s"}
            </Badge>
          </div>
          <div className="mt-4 space-y-2">
            {metrics.low_stock.length === 0 ? (
              <div className="rounded-2xl bg-brand-50 p-4 text-sm text-brand-800">
                Every line is comfortably stocked. Nice work.
              </div>
            ) : (
              metrics.low_stock.slice(0, 6).map((item) => (
                <div key={item.inventory_id} className="flex items-center gap-3 rounded-2xl bg-slate-50 px-3 py-2.5">
                  <span className="h-9 w-9 shrink-0 overflow-hidden rounded-lg bg-white">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={imageUrl(item.image_url)} alt={item.product_name} className="h-full w-full object-cover" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-ink">{item.product_name}</p>
                    <p className="text-[11px] text-slate-500">{item.warehouse_name}</p>
                  </div>
                  <span className="rounded-full bg-rose-100 px-2 py-1 text-[11px] font-bold text-rose-700">
                    {item.available_quantity} / {item.threshold}
                  </span>
                </div>
              ))
            )}
          </div>
          <Link href="/admin/inventory" className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-brand-700 hover:underline">
            Replenish inventory <ArrowUpRight className="h-3.5 w-3.5" />
          </Link>
        </section>
      </div>
    </div>
  );
}

function StatCard({
  icon,
  label,
  value,
  hint,
  tone,
  href,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  hint: string;
  tone: "brand" | "sky" | "amber" | "rose" | "slate";
  href?: string;
}) {
  const tones: Record<string, string> = {
    brand: "bg-brand-100 text-brand-700",
    sky: "bg-sky-100 text-sky-700",
    amber: "bg-amber-100 text-amber-700",
    rose: "bg-rose-100 text-rose-700",
    slate: "bg-slate-100 text-slate-600",
  };
  const body = (
    <div className="rounded-3xl border border-slate-200/70 bg-white p-5 shadow-card transition hover:-translate-y-0.5 hover:shadow-lift">
      <div className="flex items-center justify-between">
        <span className={cn("grid h-9 w-9 place-items-center rounded-xl", tones[tone])}>{icon}</span>
        {href ? <ArrowUpRight className="h-4 w-4 text-slate-300" /> : null}
      </div>
      <p className="mt-4 text-[11px] font-semibold uppercase tracking-wide text-slate-400">{label}</p>
      <p className="mt-1 text-2xl font-extrabold tracking-tight text-ink">{value}</p>
      <p className="mt-1 text-xs text-slate-500">{hint}</p>
    </div>
  );
  return href ? <Link href={href}>{body}</Link> : body;
}

function MiniStat({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className="flex items-center gap-3 rounded-2xl border border-slate-200/70 bg-white px-4 py-3 shadow-sm">
      <span className="grid h-8 w-8 place-items-center rounded-lg bg-brand-50 text-brand-700">{icon}</span>
      <div>
        <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">{label}</p>
        <p className="text-sm font-extrabold text-ink">{value}</p>
      </div>
    </div>
  );
}
