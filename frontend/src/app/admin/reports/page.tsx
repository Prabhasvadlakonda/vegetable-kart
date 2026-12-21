"use client";

import { useCallback, useEffect, useState } from "react";
import { BarChart3, Download, IndianRupee, Package, RefreshCcw, TrendingUp } from "lucide-react";

import { AdminPageHeader } from "@/components/admin-shell";
import { SalesBarChart } from "@/components/charts";
import { Button } from "@/components/ui/button";
import { PageLoader } from "@/components/ui/states";
import { api, imageUrl } from "@/lib/api";
import { cn, formatDate, formatINR, formatNumber } from "@/lib/format";
import type { Report } from "@/lib/types";

const PERIODS = [
  { value: "daily", label: "Daily", hint: "Last 14 days" },
  { value: "weekly", label: "Weekly", hint: "Last 8 weeks" },
  { value: "monthly", label: "Monthly", hint: "Last 6 months" },
];

export default function AdminReportsPage() {
  const [period, setPeriod] = useState("daily");
  const [report, setReport] = useState<Report | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (nextPeriod: string) => {
    setLoading(true);
    try {
      const data = await api<Report>(`/admin/reports?period=${nextPeriod}`);
      setReport(data);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load the report");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load(period);
  }, [load, period]);

  function exportCsv() {
    if (!report) return;
    const rows = [
      ["Period", report.period],
      ["From", report.start_date],
      ["To", report.end_date],
      ["Total revenue (paise)", String(report.total_revenue_paise)],
      ["Total orders", String(report.total_orders)],
      ["Average order value (paise)", String(report.avg_order_value_paise)],
      [],
      ["Bucket", "Revenue (paise)", "Orders"],
      ...report.series.map((point) => [point.date, String(point.revenue_paise), String(point.orders)]),
      [],
      ["Top product", "Units", "Revenue (paise)"],
      ...report.top_products.map((product) => [product.name, String(product.quantity), String(product.revenue_paise)]),
    ];
    const csv = rows.map((row) => row.map((cell) => `"${cell ?? ""}"`).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `vegetable-kart-${report.period}-report.csv`;
    anchor.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div>
      <AdminPageHeader
        title="Reports & analytics"
        description="Revenue, order volume and top sellers over daily, weekly and monthly windows."
        action={
          <div className="flex gap-2">
            <Button variant="secondary" size="sm" loading={loading} onClick={() => void load(period)}>
              <RefreshCcw className="h-3.5 w-3.5" /> Refresh
            </Button>
            <Button size="sm" onClick={exportCsv} disabled={!report}>
              <Download className="h-3.5 w-3.5" /> Export CSV
            </Button>
          </div>
        }
      />

      <div className="flex flex-wrap gap-2">
        {PERIODS.map((item) => (
          <button
            key={item.value}
            type="button"
            onClick={() => setPeriod(item.value)}
            className={cn(
              "rounded-2xl border px-4 py-2.5 text-left transition",
              period === item.value
                ? "border-brand-500 bg-brand-50"
                : "border-slate-200 bg-white hover:border-brand-300",
            )}
          >
            <span className={cn("block text-sm font-bold", period === item.value ? "text-brand-800" : "text-ink")}>
              {item.label}
            </span>
            <span className="block text-[10px] font-medium uppercase tracking-wide text-slate-400">{item.hint}</span>
          </button>
        ))}
      </div>

      {error ? <p className="mt-3 rounded-2xl bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">{error}</p> : null}

      {loading || !report ? (
        <PageLoader label="Building your report…" />
      ) : (
        <>
          <div className="mt-4 grid gap-3 sm:grid-cols-3">
            <Stat icon={<IndianRupee className="h-4 w-4" />} label="Revenue" value={formatINR(report.total_revenue_paise)} hint={`${formatDate(report.start_date)} → ${formatDate(report.end_date)}`} />
            <Stat icon={<Package className="h-4 w-4" />} label="Orders" value={formatNumber(report.total_orders)} hint="Cancelled orders excluded" />
            <Stat icon={<TrendingUp className="h-4 w-4" />} label="Avg. order value" value={formatINR(report.avg_order_value_paise)} hint="Across the selected window" />
          </div>

          <section className="mt-4 rounded-3xl border border-slate-200/70 bg-white p-5 shadow-card sm:p-6">
            <div className="flex items-center gap-2">
              <BarChart3 className="h-4 w-4 text-brand-600" />
              <h3 className="text-lg font-bold text-ink">Revenue by {period === "daily" ? "day" : period === "weekly" ? "week" : "month"}</h3>
            </div>
            <div className="mt-6">
              <SalesBarChart
                data={report.series.map((point) => ({
                  label:
                    period === "daily"
                      ? new Date(point.date).toLocaleDateString("en-IN", { day: "numeric", month: "short" })
                      : new Date(point.date).toLocaleDateString("en-IN", { day: "numeric", month: "short" }),
                  value: point.revenue_paise,
                }))}
                height={220}
              />
            </div>
          </section>

          <section className="mt-4 rounded-3xl border border-slate-200/70 bg-white p-5 shadow-card sm:p-6">
            <h3 className="text-lg font-bold text-ink">Top products in this period</h3>
            <div className="mt-4 space-y-2">
              {report.top_products.length === 0 ? (
                <p className="text-sm text-slate-500">No sales in this period.</p>
              ) : (
                report.top_products.map((product, index) => (
                  <div key={`${product.product_id}-${product.name}`} className="flex items-center gap-3 rounded-2xl bg-slate-50 px-3 py-2.5">
                    <span className="grid h-6 w-6 shrink-0 place-items-center rounded-lg bg-white text-[11px] font-bold text-slate-500">
                      {index + 1}
                    </span>
                    <span className="h-10 w-10 shrink-0 overflow-hidden rounded-xl bg-brand-50">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img src={imageUrl(product.image_url)} alt={product.name} className="h-full w-full object-cover" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-ink">{product.name}</p>
                      <p className="text-[11px] text-slate-500">{formatNumber(product.quantity)} units</p>
                    </div>
                    <span className="text-sm font-bold text-ink">{formatINR(product.revenue_paise)}</span>
                  </div>
                ))
              )}
            </div>
          </section>
        </>
      )}
    </div>
  );
}

function Stat({ icon, label, value, hint }: { icon: React.ReactNode; label: string; value: string; hint: string }) {
  return (
    <div className="rounded-3xl border border-slate-200/70 bg-white p-5 shadow-card">
      <span className="grid h-9 w-9 place-items-center rounded-xl bg-brand-100 text-brand-700">{icon}</span>
      <p className="mt-3 text-[11px] font-semibold uppercase tracking-wide text-slate-400">{label}</p>
      <p className="mt-1 text-2xl font-extrabold tracking-tight text-ink">{value}</p>
      <p className="mt-1 text-[11px] text-slate-500">{hint}</p>
    </div>
  );
}
