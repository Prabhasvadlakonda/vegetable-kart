"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  Boxes,
  CalendarClock,
  PackageCheck,
  Pencil,
  RefreshCcw,
  Search,
  Warehouse as WarehouseIcon,
} from "lucide-react";

import { AdminPageHeader } from "@/components/admin-shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { EmptyState, PageLoader } from "@/components/ui/states";
import { api, imageUrl } from "@/lib/api";
import { cn, formatDate, formatNumber } from "@/lib/format";
import type { InventoryRow, Warehouse } from "@/lib/types";

export default function AdminInventoryPage() {
  return (
    <Suspense fallback={<PageLoader label="Opening the stock room…" />}>
      <InventoryInner />
    </Suspense>
  );
}

function InventoryInner() {
  const searchParams = useSearchParams();
  const [rows, setRows] = useState<InventoryRow[]>([]);
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [warehouseId, setWarehouseId] = useState("");
  const [lowOnly, setLowOnly] = useState(searchParams.get("low") === "1");
  const [query, setQuery] = useState("");
  const [draft, setDraft] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [editing, setEditing] = useState<InventoryRow | null>(null);
  const [quantity, setQuantity] = useState("");
  const [threshold, setThreshold] = useState("");
  const [expiry, setExpiry] = useState("");
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (warehouseId) params.set("warehouse_id", warehouseId);
      if (lowOnly) params.set("low_stock", "true");
      if (query) params.set("q", query);
      const data = await api<InventoryRow[]>(`/admin/inventory?${params.toString()}`);
      setRows(data);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load inventory");
    } finally {
      setLoading(false);
    }
  }, [warehouseId, lowOnly, query]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    api<Warehouse[]>("/admin/warehouses").then(setWarehouses).catch(() => setWarehouses([]));
  }, []);

  const summary = useMemo(() => {
    const low = rows.filter((row) => row.is_low_stock).length;
    const reserved = rows.reduce((sum, row) => sum + row.reserved_quantity, 0);
    const available = rows.reduce((sum, row) => sum + row.available_quantity, 0);
    return { low, reserved, available, total: rows.length };
  }, [rows]);

  function openEdit(row: InventoryRow) {
    setEditing(row);
    setQuantity(String(row.quantity));
    setThreshold(String(row.low_stock_threshold));
    setExpiry(row.expiry_date ?? "");
    setFormError(null);
  }

  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (!editing) return;
    const qty = Number(quantity);
    if (!Number.isFinite(qty) || qty < 0) {
      setFormError("Quantity must be zero or more");
      return;
    }
    setSaving(true);
    try {
      await api<InventoryRow>(`/admin/inventory/${editing.id}`, {
        method: "PATCH",
        body: {
          quantity: qty,
          low_stock_threshold: Number(threshold) || 0,
          expiry_date: expiry || null,
        },
      });
      setEditing(null);
      await load();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Could not update inventory");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div>
      <AdminPageHeader
        title="Inventory & dark stores"
        description="Live stock across hubs. Checkout reserves units; confirmation deducts them."
        action={
          <Button variant="secondary" size="sm" loading={loading} onClick={() => void load()}>
            <RefreshCcw className="h-3.5 w-3.5" /> Refresh
          </Button>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <SummaryCard icon={<Boxes className="h-4 w-4" />} label="Stock lines" value={formatNumber(summary.total)} tone="brand" />
        <SummaryCard icon={<PackageCheck className="h-4 w-4" />} label="Available units" value={formatNumber(summary.available)} tone="sky" />
        <SummaryCard icon={<CalendarClock className="h-4 w-4" />} label="Reserved units" value={formatNumber(summary.reserved)} tone="amber" />
        <SummaryCard icon={<AlertTriangle className="h-4 w-4" />} label="Low stock lines" value={formatNumber(summary.low)} tone={summary.low ? "rose" : "slate"} />
      </div>

      <div className="mt-4 flex flex-col gap-3 rounded-3xl border border-slate-200/70 bg-white p-3 shadow-sm lg:flex-row lg:items-center lg:justify-between">
        <form
          onSubmit={(event) => {
            event.preventDefault();
            setQuery(draft.trim());
          }}
          className="relative w-full lg:w-72"
        >
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            placeholder="Search by product"
            className="h-10 w-full rounded-full border border-slate-200 bg-slate-50/70 pl-10 pr-4 text-sm outline-none focus:border-brand-400 focus:bg-white"
          />
        </form>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={warehouseId}
            onChange={(event) => setWarehouseId(event.target.value)}
            className="h-10 rounded-full border border-slate-200 bg-white px-3 text-xs font-semibold text-ink outline-none focus:border-brand-400"
          >
            <option value="">All warehouses</option>
            {warehouses.map((warehouse) => (
              <option key={warehouse.id} value={warehouse.id}>
                {warehouse.name}
              </option>
            ))}
          </select>
          <button
            type="button"
            onClick={() => setLowOnly((prev) => !prev)}
            className={cn(
              "inline-flex h-10 items-center gap-1.5 rounded-full border px-3 text-xs font-semibold transition",
              lowOnly ? "border-rose-300 bg-rose-50 text-rose-700" : "border-slate-200 bg-white text-slate-600 hover:border-rose-300",
            )}
          >
            <AlertTriangle className="h-3.5 w-3.5" /> Low stock only
          </button>
        </div>
      </div>

      {error ? <p className="mt-3 rounded-2xl bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">{error}</p> : null}

      {loading ? (
        <PageLoader label="Counting stock…" />
      ) : rows.length === 0 ? (
        <div className="mt-4">
          <EmptyState
            icon={<WarehouseIcon className="h-9 w-9" />}
            title="No stock lines here"
            description="Try another warehouse, clear the low-stock filter, or add products to this hub."
          />
        </div>
      ) : (
        <div className="mt-4 table-shell">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px]">
              <thead className="border-b border-slate-100 bg-slate-50/70">
                <tr>
                  <th className="th">Product</th>
                  <th className="th">Warehouse</th>
                  <th className="th">On hand</th>
                  <th className="th">Reserved</th>
                  <th className="th">Available</th>
                  <th className="th">Threshold</th>
                  <th className="th">Expiry</th>
                  <th className="th" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map((row) => (
                  <tr key={row.id} className="transition hover:bg-brand-50/40">
                    <td className="td">
                      <div className="flex items-center gap-3">
                        <span className="h-10 w-10 shrink-0 overflow-hidden rounded-xl bg-brand-50">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={imageUrl(row.image_url)} alt={row.product_name} className="h-full w-full object-cover" />
                        </span>
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-ink">{row.product_name}</p>
                          <p className="text-[11px] text-slate-400">{row.unit}</p>
                        </div>
                      </div>
                    </td>
                    <td className="td text-xs text-slate-600">{row.warehouse_name}</td>
                    <td className="td font-semibold text-ink">{formatNumber(row.quantity)}</td>
                    <td className="td text-amber-700">{formatNumber(row.reserved_quantity)}</td>
                    <td className="td">
                      <span
                        className={cn(
                          "rounded-full px-2.5 py-1 text-[11px] font-bold",
                          row.is_low_stock ? "bg-rose-100 text-rose-700" : "bg-brand-100 text-brand-800",
                        )}
                      >
                        {formatNumber(row.available_quantity)} {row.is_low_stock ? "· low" : ""}
                      </span>
                    </td>
                    <td className="td text-slate-500">{formatNumber(row.low_stock_threshold)}</td>
                    <td className="td text-xs text-slate-500">{row.expiry_date ? formatDate(row.expiry_date) : "—"}</td>
                    <td className="td text-right">
                      <button
                        type="button"
                        onClick={() => openEdit(row)}
                        className="rounded-lg p-2 text-slate-400 transition hover:bg-brand-50 hover:text-brand-700"
                        aria-label={`Adjust ${row.product_name}`}
                      >
                        <Pencil className="h-4 w-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Modal
        open={Boolean(editing)}
        onClose={() => setEditing(null)}
        title={editing ? `Adjust ${editing.product_name}` : "Adjust stock"}
        description={editing ? `${editing.warehouse_name} · ${editing.unit}` : undefined}
        size="sm"
      >
        {editing ? (
          <form onSubmit={save} className="space-y-3">
            <div className="grid grid-cols-2 gap-2 rounded-2xl bg-slate-50 p-3 text-center">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Reserved</p>
                <p className="text-sm font-bold text-ink">{editing.reserved_quantity}</p>
              </div>
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Available</p>
                <p className="text-sm font-bold text-ink">{editing.available_quantity}</p>
              </div>
            </div>

            <Input
              label="On-hand quantity"
              value={quantity}
              onChange={(event) => setQuantity(event.target.value)}
              inputMode="numeric"
              required
              hint="Includes reserved units. Available = on hand − reserved."
            />
            <Input
              label="Low stock threshold"
              value={threshold}
              onChange={(event) => setThreshold(event.target.value)}
              inputMode="numeric"
              required
            />
            <Input
              label="Expiry date"
              type="date"
              value={expiry}
              onChange={(event) => setExpiry(event.target.value)}
              hint="Optional. Used for freshness rotation."
            />

            {formError ? <p className="rounded-xl bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">{formError}</p> : null}

            <div className="flex justify-end gap-2 pt-1">
              <Button type="button" variant="secondary" onClick={() => setEditing(null)}>
                Cancel
              </Button>
              <Button type="submit" loading={saving}>
                Save stock
              </Button>
            </div>
          </form>
        ) : null}
      </Modal>
    </div>
  );
}

function SummaryCard({
  icon,
  label,
  value,
  tone,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  tone: "brand" | "sky" | "amber" | "rose" | "slate";
}) {
  const tones: Record<string, string> = {
    brand: "bg-brand-100 text-brand-700",
    sky: "bg-sky-100 text-sky-700",
    amber: "bg-amber-100 text-amber-700",
    rose: "bg-rose-100 text-rose-700",
    slate: "bg-slate-100 text-slate-600",
  };
  return (
    <div className="flex items-center gap-3 rounded-2xl border border-slate-200/70 bg-white px-4 py-3.5 shadow-sm">
      <span className={cn("grid h-9 w-9 place-items-center rounded-xl", tones[tone])}>{icon}</span>
      <div>
        <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">{label}</p>
        <p className="text-lg font-extrabold text-ink">{value}</p>
      </div>
    </div>
  );
}
