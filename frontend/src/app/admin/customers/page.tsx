"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  MapPin,
  RefreshCcw,
  Search,
  ShieldCheck,
  ShieldOff,
  UserRound,
  Users,
} from "lucide-react";

import { AdminPageHeader } from "@/components/admin-shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { EmptyState, PageLoader } from "@/components/ui/states";
import { api } from "@/lib/api";
import { formatDate, formatINR, formatNumber } from "@/lib/format";
import type { Customer } from "@/lib/types";

export default function AdminCustomersPage() {
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [query, setQuery] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selected, setSelected] = useState<Customer | null>(null);
  const [working, setWorking] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await api<Customer[]>("/admin/customers");
      setCustomers(data);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load customers");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase();
    if (!term) return customers;
    return customers.filter(
      (customer) =>
        customer.name.toLowerCase().includes(term) ||
        customer.email.toLowerCase().includes(term) ||
        (customer.phone ?? "").includes(term),
    );
  }, [customers, query]);

  const stats = useMemo(() => {
    const spend = customers.reduce((sum, customer) => sum + customer.total_spent_paise, 0);
    const repeat = customers.filter((customer) => customer.order_count > 1).length;
    return { spend, repeat };
  }, [customers]);

  async function toggleActive(customer: Customer) {
    setWorking(customer.id);
    try {
      const updated = await api<{ id: string; is_active: boolean }>(`/admin/customers/${customer.id}`, {
        method: "PATCH",
        body: { is_active: !customer.is_active },
      });
      setCustomers((prev) =>
        prev.map((item) => (item.id === updated.id ? { ...item, is_active: updated.is_active } : item)),
      );
      setSelected((prev) => (prev && prev.id === updated.id ? { ...prev, is_active: updated.is_active } : prev));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update the customer");
    } finally {
      setWorking(null);
    }
  }

  return (
    <div>
      <AdminPageHeader
        title="Customers"
        description="Lifetime value, order frequency and saved addresses for every shopper."
        action={
          <Button variant="secondary" size="sm" loading={loading} onClick={() => void load()}>
            <RefreshCcw className="h-3.5 w-3.5" /> Refresh
          </Button>
        }
      />

      <div className="grid gap-3 sm:grid-cols-3">
        <Metric icon={<Users className="h-4 w-4" />} label="Customers" value={formatNumber(customers.length)} />
        <Metric icon={<ShieldCheck className="h-4 w-4" />} label="Repeat buyers" value={formatNumber(stats.repeat)} />
        <Metric icon={<UserRound className="h-4 w-4" />} label="Lifetime spend" value={formatINR(stats.spend)} />
      </div>

      <div className="mt-4 flex items-center justify-between gap-3 rounded-3xl border border-slate-200/70 bg-white p-3 shadow-sm">
        <div className="relative w-full sm:w-80">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search name, email or phone"
            className="h-10 w-full rounded-full border border-slate-200 bg-slate-50/70 pl-10 pr-4 text-sm outline-none focus:border-brand-400 focus:bg-white"
          />
        </div>
        <p className="hidden text-xs text-slate-500 sm:block">{filtered.length} shown</p>
      </div>

      {error ? <p className="mt-3 rounded-2xl bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">{error}</p> : null}

      {loading ? (
        <PageLoader label="Loading customer records…" />
      ) : filtered.length === 0 ? (
        <div className="mt-4">
          <EmptyState icon={<Users className="h-9 w-9" />} title="No customers match" description="Try a different search term." />
        </div>
      ) : (
        <div className="mt-4 table-shell">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px]">
              <thead className="border-b border-slate-100 bg-slate-50/70">
                <tr>
                  <th className="th">Customer</th>
                  <th className="th">Contact</th>
                  <th className="th">Orders</th>
                  <th className="th">Spent</th>
                  <th className="th">Last order</th>
                  <th className="th">Status</th>
                  <th className="th" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filtered.map((customer) => (
                  <tr key={customer.id} className="transition hover:bg-brand-50/40">
                    <td className="td">
                      <div className="flex items-center gap-3">
                        <span className="grid h-9 w-9 place-items-center rounded-full bg-brand-100 text-xs font-bold text-brand-700">
                          {customer.name.slice(0, 1).toUpperCase()}
                        </span>
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-ink">{customer.name}</p>
                          <p className="text-[11px] text-slate-400">Joined {formatDate(customer.created_at)}</p>
                        </div>
                      </div>
                    </td>
                    <td className="td">
                      <p className="text-xs text-slate-600">{customer.email}</p>
                      <p className="text-[11px] text-slate-400">{customer.phone ?? "No phone"}</p>
                    </td>
                    <td className="td font-semibold text-ink">{formatNumber(customer.order_count)}</td>
                    <td className="td font-bold text-ink">{formatINR(customer.total_spent_paise)}</td>
                    <td className="td text-xs text-slate-500">{customer.last_order_at ? formatDate(customer.last_order_at) : "—"}</td>
                    <td className="td">
                      <Badge tone={customer.is_active ? "brand" : "rose"}>{customer.is_active ? "Active" : "Blocked"}</Badge>
                    </td>
                    <td className="td text-right">
                      <Button size="sm" variant="secondary" onClick={() => setSelected(customer)}>
                        View
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Modal
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={selected?.name}
        description={selected ? `${selected.email} · ${selected.phone ?? "no phone"}` : undefined}
        size="lg"
      >
        {selected ? (
          <div className="space-y-4">
            <div className="grid grid-cols-3 gap-2 rounded-2xl bg-slate-50 p-3 text-center">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Orders</p>
                <p className="text-sm font-extrabold text-ink">{selected.order_count}</p>
              </div>
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Spent</p>
                <p className="text-sm font-extrabold text-ink">{formatINR(selected.total_spent_paise)}</p>
              </div>
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">Status</p>
                <p className="text-sm font-extrabold text-ink">{selected.is_active ? "Active" : "Blocked"}</p>
              </div>
            </div>

            <div>
              <p className="mb-2 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-slate-500">
                <MapPin className="h-3.5 w-3.5 text-brand-600" /> Saved addresses
              </p>
              {selected.addresses.length === 0 ? (
                <p className="text-sm text-slate-500">No saved addresses.</p>
              ) : (
                <div className="space-y-2">
                  {selected.addresses.map((address) => (
                    <div key={address.id} className="rounded-2xl border border-slate-200 px-3.5 py-3">
                      <div className="flex items-center justify-between gap-2">
                        <Badge tone={address.is_default ? "brand" : "slate"}>
                          {address.label} {address.is_default ? "· Default" : ""}
                        </Badge>
                        <span className="text-[11px] text-slate-400">{address.phone}</span>
                      </div>
                      <p className="mt-2 text-xs leading-relaxed text-slate-600">
                        {[address.line1, address.line2, address.landmark].filter(Boolean).join(", ")}
                        <br />
                        {address.city}, {address.state} — {address.pincode}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="flex justify-end border-t border-slate-100 pt-3">
              <Button
                variant={selected.is_active ? "danger" : "primary"}
                loading={working === selected.id}
                onClick={() => void toggleActive(selected)}
              >
                {selected.is_active ? <ShieldOff className="h-4 w-4" /> : <ShieldCheck className="h-4 w-4" />}
                {selected.is_active ? "Block customer" : "Reactivate customer"}
              </Button>
            </div>
          </div>
        ) : null}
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
