"use client";

import { useCallback, useEffect, useState } from "react";
import { BadgePercent, CalendarClock, Plus, RefreshCcw, Tag, Ticket, Trash2 } from "lucide-react";

import { AdminPageHeader } from "@/components/admin-shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { EmptyState, PageLoader } from "@/components/ui/states";
import { api } from "@/lib/api";
import { cn, formatDate, formatINR } from "@/lib/format";
import type { Coupon } from "@/lib/types";

const EMPTY = {
  code: "",
  description: "",
  discount_type: "percent" as "percent" | "fixed",
  value: "",
  min_order: "199",
  max_discount: "",
  usage_limit: "",
  first_order_only: false,
  valid_until: "",
};

export default function AdminCouponsPage() {
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ ...EMPTY });
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [working, setWorking] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await api<Coupon[]>("/admin/coupons");
      setCoupons(data);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load coupons");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function create(event: React.FormEvent) {
    event.preventDefault();
    setFormError(null);
    if (form.code.trim().length < 2) {
      setFormError("Enter a coupon code");
      return;
    }
    const rawValue = Number(form.value);
    if (!rawValue || rawValue < 1) {
      setFormError("Enter a discount value");
      return;
    }
    const value = form.discount_type === "fixed" ? Math.round(rawValue * 100) : Math.round(rawValue);
    if (form.discount_type === "percent" && value > 90) {
      setFormError("Percentage discount cannot exceed 90%");
      return;
    }
    setSaving(true);
    try {
      await api<Coupon>("/admin/coupons", {
        method: "POST",
        body: {
          code: form.code.trim().toUpperCase(),
          description: form.description.trim(),
          discount_type: form.discount_type,
          value,
          min_order_paise: Math.round(Number(form.min_order || "0") * 100),
          max_discount_paise: form.max_discount ? Math.round(Number(form.max_discount) * 100) : null,
          usage_limit: form.usage_limit ? Number(form.usage_limit) : null,
          first_order_only: form.first_order_only,
          valid_until: form.valid_until ? `${form.valid_until}T23:59:59Z` : null,
          is_active: true,
        },
      });
      setOpen(false);
      setForm({ ...EMPTY });
      await load();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Could not create the coupon");
    } finally {
      setSaving(false);
    }
  }

  async function toggle(coupon: Coupon) {
    setWorking(coupon.id);
    try {
      const updated = await api<Coupon>(`/admin/coupons/${coupon.id}`, {
        method: "PATCH",
        body: { is_active: !coupon.is_active },
      });
      setCoupons((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update the coupon");
    } finally {
      setWorking(null);
    }
  }

  async function remove(coupon: Coupon) {
    setWorking(coupon.id);
    try {
      const updated = await api<Coupon>(`/admin/coupons/${coupon.id}`, { method: "DELETE" });
      setCoupons((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not deactivate the coupon");
    } finally {
      setWorking(null);
    }
  }

  const active = coupons.filter((coupon) => coupon.is_active).length;
  const redemptions = coupons.reduce((sum, coupon) => sum + coupon.used_count, 0);

  return (
    <div>
      <AdminPageHeader
        title="Coupons & offers"
        description="Percentage or flat discounts, first-order incentives and usage caps."
        action={
          <div className="flex gap-2">
            <Button variant="secondary" size="sm" loading={loading} onClick={() => void load()}>
              <RefreshCcw className="h-3.5 w-3.5" /> Refresh
            </Button>
            <Button size="sm" onClick={() => setOpen(true)}>
              <Plus className="h-3.5 w-3.5" /> New coupon
            </Button>
          </div>
        }
      />

      <div className="grid gap-3 sm:grid-cols-3">
        <Metric icon={<Ticket className="h-4 w-4" />} label="Active coupons" value={`${active} / ${coupons.length}`} />
        <Metric icon={<BadgePercent className="h-4 w-4" />} label="Redemptions" value={String(redemptions)} />
        <Metric icon={<Tag className="h-4 w-4" />} label="Best offer" value={bestOffer(coupons)} />
      </div>

      {error ? <p className="mt-3 rounded-2xl bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">{error}</p> : null}

      {loading ? (
        <PageLoader label="Loading coupon wallet…" />
      ) : coupons.length === 0 ? (
        <div className="mt-4">
          <EmptyState
            icon={<Ticket className="h-9 w-9" />}
            title="No coupons yet"
            description="Create a welcome offer or a festival discount to get started."
            action={<Button onClick={() => setOpen(true)}>Create a coupon</Button>}
          />
        </div>
      ) : (
        <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {coupons.map((coupon) => (
            <div
              key={coupon.id}
              className={cn(
                "relative overflow-hidden rounded-3xl border bg-white p-5 shadow-card",
                coupon.is_active ? "border-brand-200" : "border-slate-200 opacity-75",
              )}
            >
              <span className="absolute -left-3 top-1/2 h-6 w-6 -translate-y-1/2 rounded-full bg-[#f5f7f4]" />
              <span className="absolute -right-3 top-1/2 h-6 w-6 -translate-y-1/2 rounded-full bg-[#f5f7f4]" />
              <div className="flex items-start justify-between gap-2">
                <Badge tone={coupon.discount_type === "percent" ? "brand" : "amber"}>
                  <BadgePercent className="h-3 w-3" />
                  {coupon.discount_type === "percent" ? `${coupon.value}% off` : `${formatINR(coupon.value)} off`}
                </Badge>
                <Badge tone={coupon.is_active ? "brand" : "slate"}>{coupon.is_active ? "Active" : "Paused"}</Badge>
              </div>
              <p className="mt-3 text-xl font-extrabold tracking-wide text-ink">{coupon.code}</p>
              <p className="mt-1 min-h-[2rem] text-xs leading-relaxed text-slate-500">{coupon.description}</p>

              <div className="mt-3 space-y-1 text-[11px] text-slate-500">
                <p>Min. order {formatINR(coupon.min_order_paise)}{coupon.max_discount_paise ? ` · cap ${formatINR(coupon.max_discount_paise)}` : ""}</p>
                <p>
                  Used {coupon.used_count}
                  {coupon.usage_limit ? ` / ${coupon.usage_limit}` : ""}
                  {coupon.first_order_only ? " · first order only" : ""}
                </p>
                {coupon.valid_until ? (
                  <p className="inline-flex items-center gap-1">
                    <CalendarClock className="h-3 w-3" /> Valid until {formatDate(coupon.valid_until)}
                  </p>
                ) : null}
              </div>

              <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3">
                <button
                  type="button"
                  disabled={working === coupon.id}
                  onClick={() => void toggle(coupon)}
                  className="text-xs font-semibold text-brand-700 hover:underline disabled:opacity-50"
                >
                  {coupon.is_active ? "Pause offer" : "Reactivate"}
                </button>
                <button
                  type="button"
                  disabled={working === coupon.id || !coupon.is_active}
                  onClick={() => void remove(coupon)}
                  className="rounded-lg p-1.5 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600 disabled:opacity-30"
                  aria-label={`Deactivate ${coupon.code}`}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Create a coupon"
        description="Discounts are applied to the item subtotal before delivery and packaging."
        size="lg"
      >
        <form onSubmit={create} className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <Input
              label="Coupon code"
              value={form.code}
              onChange={(event) => setForm({ ...form, code: event.target.value.toUpperCase() })}
              placeholder="FRESH50"
              required
            />
            <Select
              label="Discount type"
              value={form.discount_type}
              onChange={(event) =>
                setForm({ ...form, discount_type: event.target.value as "percent" | "fixed" })
              }
            >
              <option value="percent">Percentage off</option>
              <option value="fixed">Flat amount off</option>
            </Select>
          </div>

          <Input
            label="Description"
            value={form.description}
            onChange={(event) => setForm({ ...form, description: event.target.value })}
            placeholder="Flat ₹50 off on orders above ₹499"
            required
          />

          <div className="grid gap-3 sm:grid-cols-3">
            <Input
              label={form.discount_type === "percent" ? "Percent off (%)" : "Amount off (₹)"}
              value={form.value}
              onChange={(event) => setForm({ ...form, value: event.target.value })}
              inputMode="numeric"
              required
            />
            <Input
              label="Min. order (₹)"
              value={form.min_order}
              onChange={(event) => setForm({ ...form, min_order: event.target.value })}
              inputMode="numeric"
            />
            <Input
              label="Max discount (₹)"
              value={form.max_discount}
              onChange={(event) => setForm({ ...form, max_discount: event.target.value })}
              inputMode="numeric"
              hint="Optional cap for % coupons"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <Input
              label="Usage limit"
              value={form.usage_limit}
              onChange={(event) => setForm({ ...form, usage_limit: event.target.value })}
              inputMode="numeric"
              hint="Leave blank for unlimited"
            />
            <Input
              label="Valid until"
              type="date"
              value={form.valid_until}
              onChange={(event) => setForm({ ...form, valid_until: event.target.value })}
              hint="Optional expiry date"
            />
          </div>

          <label className="flex items-center gap-2 rounded-2xl bg-slate-50 px-4 py-3 text-sm font-medium text-slate-700">
            <input
              type="checkbox"
              checked={form.first_order_only}
              onChange={(event) => setForm({ ...form, first_order_only: event.target.checked })}
              className="h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
            />
            Valid on first order only
          </label>

          {formError ? <p className="rounded-xl bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">{formError}</p> : null}

          <div className="flex justify-end gap-2 pt-1">
            <Button type="button" variant="secondary" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={saving}>
              Create coupon
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

function bestOffer(coupons: Coupon[]): string {
  const active = coupons.filter((coupon) => coupon.is_active);
  if (active.length === 0) return "—";
  const percent = active.filter((coupon) => coupon.discount_type === "percent").sort((a, b) => b.value - a.value)[0];
  const fixed = active.filter((coupon) => coupon.discount_type === "fixed").sort((a, b) => b.value - a.value)[0];
  if (percent && (!fixed || percent.value * 100 > fixed.value)) return `${percent.value}% off`;
  if (fixed) return `${formatINR(fixed.value)} off`;
  return "—";
}

function Metric({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className="flex items-center gap-3 rounded-2xl border border-slate-200/70 bg-white px-4 py-3.5 shadow-sm">
      <span className="grid h-9 w-9 place-items-center rounded-xl bg-brand-100 text-brand-700">{icon}</span>
      <div>
        <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">{label}</p>
        <p className="text-lg font-extrabold text-ink">{value}</p>
      </div>
    </div>
  );
}
