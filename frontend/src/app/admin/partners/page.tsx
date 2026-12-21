"use client";

import { useCallback, useEffect, useState } from "react";
import {
  BadgeCheck,
  Bike,
  IndianRupee,
  Plus,
  RefreshCcw,
  ShieldCheck,
  Star,
  Truck,
  UserPlus,
} from "lucide-react";

import { AdminPageHeader } from "@/components/admin-shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { EmptyState, PageLoader } from "@/components/ui/states";
import { api } from "@/lib/api";
import { cn, formatINR, formatNumber } from "@/lib/format";
import type { Partner } from "@/lib/types";

const EMPTY = {
  name: "",
  email: "",
  phone: "",
  password: "",
  vehicle_type: "Bike",
  vehicle_number: "",
  license_number: "",
};

export default function AdminPartnersPage() {
  const [partners, setPartners] = useState<Partner[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [working, setWorking] = useState<string | null>(null);

  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ ...EMPTY });
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await api<Partner[]>("/admin/partners");
      setPartners(data);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load delivery partners");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function patch(partner: Partner, body: Record<string, boolean>) {
    setWorking(partner.id);
    try {
      const updated = await api<Partner>(`/admin/partners/${partner.id}`, { method: "PATCH", body });
      setPartners((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update the partner");
    } finally {
      setWorking(null);
    }
  }

  async function create(event: React.FormEvent) {
    event.preventDefault();
    setFormError(null);
    if (form.password.length < 8) {
      setFormError("Password must be at least 8 characters");
      return;
    }
    setSaving(true);
    try {
      await api<Partner>("/admin/partners", {
        method: "POST",
        body: {
          name: form.name.trim(),
          email: form.email.trim(),
          phone: form.phone.trim(),
          password: form.password,
          vehicle_type: form.vehicle_type,
          vehicle_number: form.vehicle_number || null,
          license_number: form.license_number || null,
        },
      });
      setOpen(false);
      setForm({ ...EMPTY });
      await load();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Could not create the partner");
    } finally {
      setSaving(false);
    }
  }

  const online = partners.filter((partner) => partner.is_available && partner.is_active).length;
  const verified = partners.filter((partner) => partner.is_verified).length;
  const earnings = partners.reduce((sum, partner) => sum + partner.earnings_paise, 0);

  return (
    <div>
      <AdminPageHeader
        title="Delivery partners"
        description="Verify riders, track availability and monitor delivery earnings."
        action={
          <div className="flex gap-2">
            <Button variant="secondary" size="sm" loading={loading} onClick={() => void load()}>
              <RefreshCcw className="h-3.5 w-3.5" /> Refresh
            </Button>
            <Button size="sm" onClick={() => setOpen(true)}>
              <UserPlus className="h-3.5 w-3.5" /> Add rider
            </Button>
          </div>
        }
      />

      <div className="grid gap-3 sm:grid-cols-3">
        <Metric icon={<Bike className="h-4 w-4" />} label="Riders online" value={`${online} / ${partners.length}`} />
        <Metric icon={<ShieldCheck className="h-4 w-4" />} label="Verified" value={formatNumber(verified)} />
        <Metric icon={<IndianRupee className="h-4 w-4" />} label="Payouts to date" value={formatINR(earnings)} />
      </div>

      {error ? <p className="mt-3 rounded-2xl bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">{error}</p> : null}

      {loading ? (
        <PageLoader label="Loading the rider roster…" />
      ) : partners.length === 0 ? (
        <div className="mt-4">
          <EmptyState
            icon={<Truck className="h-9 w-9" />}
            title="No delivery partners yet"
            description="Add your first rider to start dispatching orders."
            action={<Button onClick={() => setOpen(true)}>Add a rider</Button>}
          />
        </div>
      ) : (
        <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {partners.map((partner) => (
            <div key={partner.id} className="rounded-3xl border border-slate-200/70 bg-white p-5 shadow-card">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <span className="grid h-11 w-11 place-items-center rounded-2xl bg-brand-100 text-sm font-extrabold text-brand-700">
                    {partner.name.slice(0, 1).toUpperCase()}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-bold text-ink">{partner.name}</p>
                    <p className="truncate text-[11px] text-slate-500">{partner.email}</p>
                  </div>
                </div>
                <Badge tone={partner.is_available && partner.is_active ? "brand" : "slate"}>
                  {partner.is_available && partner.is_active ? "Online" : "Offline"}
                </Badge>
              </div>

              <div className="mt-3 flex flex-wrap items-center gap-1.5">
                {partner.is_verified ? (
                  <Badge tone="sky"><BadgeCheck className="h-3 w-3" /> Verified</Badge>
                ) : (
                  <Badge tone="amber">Unverified</Badge>
                )}
                <Badge tone="slate"><Bike className="h-3 w-3" /> {partner.vehicle_type}</Badge>
                {partner.vehicle_number ? <Badge tone="slate">{partner.vehicle_number}</Badge> : null}
              </div>

              <div className="mt-4 grid grid-cols-3 gap-2 rounded-2xl bg-slate-50 p-3 text-center">
                <div>
                  <p className="text-[9px] font-semibold uppercase tracking-wide text-slate-400">Deliveries</p>
                  <p className="text-sm font-extrabold text-ink">{partner.total_deliveries}</p>
                </div>
                <div>
                  <p className="text-[9px] font-semibold uppercase tracking-wide text-slate-400">Active</p>
                  <p className="text-sm font-extrabold text-ink">{partner.active_orders}</p>
                </div>
                <div>
                  <p className="text-[9px] font-semibold uppercase tracking-wide text-slate-400">Rating</p>
                  <p className="inline-flex items-center gap-0.5 text-sm font-extrabold text-ink">
                    <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
                    {partner.rating.toFixed(1)}
                  </p>
                </div>
              </div>

              <div className="mt-3 flex items-center justify-between text-xs">
                <span className="text-slate-500">Earnings</span>
                <span className="font-bold text-ink">{formatINR(partner.earnings_paise)}</span>
              </div>

              <div className="mt-4 flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={working === partner.id}
                  onClick={() => void patch(partner, { is_verified: !partner.is_verified })}
                  className={cn(
                    "rounded-full px-3 py-1.5 text-[11px] font-semibold transition",
                    partner.is_verified
                      ? "bg-slate-100 text-slate-600 hover:bg-slate-200"
                      : "bg-sky-600 text-white hover:bg-sky-700",
                  )}
                >
                  {partner.is_verified ? "Unverify" : "Verify"}
                </button>
                <button
                  type="button"
                  disabled={working === partner.id}
                  onClick={() => void patch(partner, { is_active: !partner.is_active })}
                  className={cn(
                    "rounded-full px-3 py-1.5 text-[11px] font-semibold transition",
                    partner.is_active
                      ? "bg-rose-50 text-rose-700 hover:bg-rose-100"
                      : "bg-brand-600 text-white hover:bg-brand-700",
                  )}
                >
                  {partner.is_active ? "Suspend" : "Reactivate"}
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        title="Add a delivery partner"
        description="They can sign in immediately with these credentials."
        size="lg"
      >
        <form onSubmit={create} className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <Input label="Full name" value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} required />
            <Input label="Phone" value={form.phone} onChange={(event) => setForm({ ...form, phone: event.target.value })} required />
          </div>
          <Input
            label="Email"
            type="email"
            value={form.email}
            onChange={(event) => setForm({ ...form, email: event.target.value })}
            required
          />
          <Input
            label="Temporary password"
            type="text"
            value={form.password}
            onChange={(event) => setForm({ ...form, password: event.target.value })}
            hint="At least 8 characters. Share securely with the rider."
            required
          />
          <div className="grid gap-3 sm:grid-cols-3">
            <Select
              label="Vehicle"
              value={form.vehicle_type}
              onChange={(event) => setForm({ ...form, vehicle_type: event.target.value })}
            >
              <option value="Bike">Bike</option>
              <option value="Scooter">Scooter</option>
              <option value="EV Scooter">EV Scooter</option>
              <option value="Cycle">Cycle</option>
            </Select>
            <Input
              label="Vehicle number"
              value={form.vehicle_number}
              onChange={(event) => setForm({ ...form, vehicle_number: event.target.value })}
              placeholder="TS 09 AB 1234"
            />
            <Input
              label="License number"
              value={form.license_number}
              onChange={(event) => setForm({ ...form, license_number: event.target.value })}
            />
          </div>

          {formError ? <p className="rounded-xl bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">{formError}</p> : null}

          <div className="flex justify-end gap-2 pt-1">
            <Button type="button" variant="secondary" onClick={() => setOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={saving}>
              <Plus className="h-4 w-4" /> Create rider
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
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
