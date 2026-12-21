"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Bike,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  MapPin,
  Package,
  Phone,
  RefreshCcw,
  Search,
  Truck,
  UserRound,
} from "lucide-react";

import { AdminPageHeader } from "@/components/admin-shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { EmptyState, PageLoader } from "@/components/ui/states";
import { api } from "@/lib/api";
import { cn, formatDate, formatINR, statusLabel, statusTone } from "@/lib/format";
import type { Order, OrderList, Partner } from "@/lib/types";

const TABS = [
  { value: "", label: "All" },
  { value: "PENDING", label: "Awaiting payment" },
  { value: "CONFIRMED", label: "Confirmed" },
  { value: "PACKING", label: "Packing" },
  { value: "READY_FOR_PICKUP", label: "Ready" },
  { value: "OUT_FOR_DELIVERY", label: "On the way" },
  { value: "DELIVERED", label: "Delivered" },
  { value: "CANCELLED", label: "Cancelled" },
];

const NEXT_STATUS: Record<string, { status: string; label: string }[]> = {
  PENDING: [
    { status: "CONFIRMED", label: "Confirm order" },
    { status: "CANCELLED", label: "Cancel order" },
  ],
  CONFIRMED: [
    { status: "PACKING", label: "Start packing" },
    { status: "CANCELLED", label: "Cancel order" },
  ],
  PACKING: [
    { status: "READY_FOR_PICKUP", label: "Mark ready" },
    { status: "CANCELLED", label: "Cancel order" },
  ],
  READY_FOR_PICKUP: [
    { status: "OUT_FOR_DELIVERY", label: "Dispatch with rider" },
    { status: "CANCELLED", label: "Cancel order" },
  ],
  OUT_FOR_DELIVERY: [{ status: "DELIVERED", label: "Mark delivered" }],
  DELIVERED: [],
  CANCELLED: [],
};

export default function AdminOrdersPage() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState("");
  const [query, setQuery] = useState("");
  const [searchDraft, setSearchDraft] = useState("");
  const [loading, setLoading] = useState(true);
  const [partners, setPartners] = useState<Partner[]>([]);
  const [selected, setSelected] = useState<Order | null>(null);
  const [partnerId, setPartnerId] = useState("");
  const [note, setNote] = useState("");
  const [working, setWorking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const pageSize = 20;

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ page: String(page), page_size: String(pageSize) });
      if (status) params.set("status", status);
      if (query) params.set("q", query);
      const data = await api<OrderList>(`/admin/orders?${params.toString()}`);
      setOrders(data.items);
      setTotal(data.total);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load orders");
    } finally {
      setLoading(false);
    }
  }, [page, status, query]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    api<Partner[]>("/admin/partners")
      .then((data) => setPartners(data.filter((partner) => partner.is_active)))
      .catch(() => setPartners([]));
  }, []);

  useEffect(() => {
    setPage(1);
  }, [status, query]);

  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  function openOrder(order: Order) {
    setSelected(order);
    setPartnerId(order.delivery?.id ? "" : "");
    setNote("");
  }

  async function refreshSelected() {
    if (!selected) return;
    try {
      const updated = await api<Order>(`/admin/orders/${selected.id}`);
      setSelected(updated);
      setOrders((prev) => prev.map((order) => (order.id === updated.id ? updated : order)));
    } catch {
      /* ignore */
    }
  }

  async function transition(next: string) {
    if (!selected) return;
    setWorking(true);
    try {
      const updated = await api<Order>(`/admin/orders/${selected.id}/status`, {
        method: "PATCH",
        body: { status: next, note: note || null },
      });
      setSelected(updated);
      setOrders((prev) => prev.map((order) => (order.id === updated.id ? updated : order)));
      setNote("");
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update the order");
    } finally {
      setWorking(false);
    }
  }

  async function assign() {
    if (!selected || !partnerId) return;
    setWorking(true);
    try {
      const updated = await api<Order>(`/admin/orders/${selected.id}/assign`, {
        method: "POST",
        body: { partner_id: partnerId },
      });
      setSelected(updated);
      setOrders((prev) => prev.map((order) => (order.id === updated.id ? updated : order)));
      setPartnerId("");
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not assign the rider");
    } finally {
      setWorking(false);
    }
  }

  async function refund() {
    if (!selected) return;
    setWorking(true);
    try {
      const updated = await api<Order>(`/admin/orders/${selected.id}/refund`, { method: "POST" });
      setSelected(updated);
      setOrders((prev) => prev.map((order) => (order.id === updated.id ? updated : order)));
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not process the refund");
    } finally {
      setWorking(false);
    }
  }

  const availablePartners = useMemo(
    () => partners.filter((partner) => partner.is_verified && partner.is_available),
    [partners],
  );

  return (
    <div>
      <AdminPageHeader
        title="Order board"
        description="Move orders through packing, dispatch and delivery with a full audit trail."
        action={
          <Button variant="secondary" size="sm" loading={loading} onClick={() => void load()}>
            <RefreshCcw className="h-3.5 w-3.5" /> Refresh
          </Button>
        }
      />

      <div className="flex flex-col gap-3 rounded-3xl border border-slate-200/70 bg-white p-3 shadow-sm lg:flex-row lg:items-center lg:justify-between">
        <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto">
          {TABS.map((tab) => (
            <button
              key={tab.value || "all"}
              type="button"
              onClick={() => setStatus(tab.value)}
              className={cn(
                "whitespace-nowrap rounded-full px-3 py-1.5 text-xs font-semibold transition",
                status === tab.value
                  ? "bg-brand-600 text-white"
                  : "text-slate-600 hover:bg-brand-50 hover:text-brand-700",
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <form
          onSubmit={(event) => {
            event.preventDefault();
            setQuery(searchDraft.trim());
          }}
          className="relative w-full lg:w-72"
        >
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            value={searchDraft}
            onChange={(event) => setSearchDraft(event.target.value)}
            placeholder="Order #, customer, pincode"
            className="h-10 w-full rounded-full border border-slate-200 bg-slate-50/70 pl-10 pr-4 text-sm outline-none focus:border-brand-400 focus:bg-white"
          />
        </form>
      </div>

      {error ? (
        <p className="mt-3 rounded-2xl bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">{error}</p>
      ) : null}

      {loading ? (
        <PageLoader label="Loading the order board…" />
      ) : orders.length === 0 ? (
        <div className="mt-4">
          <EmptyState
            icon={<Package className="h-9 w-9" />}
            title="No orders in this view"
            description="Try a different status tab or clear the search."
          />
        </div>
      ) : (
        <div className="mt-4 table-shell">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[860px]">
              <thead className="border-b border-slate-100 bg-slate-50/70">
                <tr>
                  <th className="th">Order</th>
                  <th className="th">Customer</th>
                  <th className="th">Items</th>
                  <th className="th">Total</th>
                  <th className="th">Payment</th>
                  <th className="th">Status</th>
                  <th className="th">Placed</th>
                  <th className="th" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {orders.map((order) => (
                  <tr key={order.id} className="transition hover:bg-brand-50/40">
                    <td className="td">
                      <span className="font-bold text-ink">#{order.order_number}</span>
                      <span className="mt-0.5 block text-[11px] text-slate-400">{order.warehouse_name}</span>
                    </td>
                    <td className="td">
                      <span className="block font-semibold text-ink">{order.customer_name ?? order.recipient_name}</span>
                      <span className="text-[11px] text-slate-400">{order.pincode}</span>
                    </td>
                    <td className="td text-slate-500">{order.item_count}</td>
                    <td className="td font-bold text-ink">{formatINR(order.total_paise)}</td>
                    <td className="td">
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-600">
                        {order.payment_method === "COD" ? <Truck className="h-3.5 w-3.5" /> : <CreditCard className="h-3.5 w-3.5" />}
                        {order.payment_method === "COD" ? "COD" : "Online"}
                      </span>
                      <span className="mt-0.5 block text-[11px] text-slate-400">{statusLabel(order.payment_status)}</span>
                    </td>
                    <td className="td">
                      <span className={cn("rounded-full px-2.5 py-1 text-[11px] font-bold ring-1 ring-inset", statusTone(order.status))}>
                        {statusLabel(order.status)}
                      </span>
                    </td>
                    <td className="td text-xs text-slate-500">{formatDate(order.created_at, true)}</td>
                    <td className="td text-right">
                      <Button size="sm" variant="secondary" onClick={() => openOrder(order)}>
                        Manage
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 px-4 py-3">
            <p className="text-xs text-slate-500">
              Showing {orders.length} of {total} orders
            </p>
            <div className="flex items-center gap-2">
              <Button size="sm" variant="secondary" disabled={page <= 1} onClick={() => setPage((value) => value - 1)}>
                <ChevronLeft className="h-3.5 w-3.5" /> Prev
              </Button>
              <span className="text-xs font-semibold text-slate-600">
                {page} / {totalPages}
              </span>
              <Button
                size="sm"
                variant="secondary"
                disabled={page >= totalPages}
                onClick={() => setPage((value) => value + 1)}
              >
                Next <ChevronRight className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>
        </div>
      )}

      <Modal
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        title={selected ? `Order #${selected.order_number}` : "Order"}
        description={selected ? `${statusLabel(selected.status)} · ${formatDate(selected.created_at, true)}` : undefined}
        size="xl"
      >
        {selected ? (
          <div className="space-y-5">
            <div className="grid gap-3 sm:grid-cols-3">
              <InfoTile label="Customer" value={selected.customer_name ?? selected.recipient_name} icon={<UserRound className="h-3.5 w-3.5" />} />
              <InfoTile label="Phone" value={selected.phone} icon={<Phone className="h-3.5 w-3.5" />} />
              <InfoTile label="Total" value={formatINR(selected.total_paise)} icon={<CreditCard className="h-3.5 w-3.5" />} />
            </div>

            <div className="rounded-2xl border border-slate-200 p-4">
              <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-slate-500">
                <MapPin className="h-3.5 w-3.5 text-brand-600" /> Delivery address
              </p>
              <p className="mt-2 text-sm font-semibold text-ink">{selected.recipient_name}</p>
              <p className="mt-0.5 text-xs leading-relaxed text-slate-500">
                {[selected.line1, selected.line2, selected.landmark].filter(Boolean).join(", ")}
                <br />
                {selected.city}, {selected.state} — {selected.pincode}
              </p>
              {selected.delivery_instructions ? (
                <p className="mt-2 rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-800">“{selected.delivery_instructions}”</p>
              ) : null}
            </div>

            <div className="rounded-2xl border border-slate-200">
              <div className="border-b border-slate-100 px-4 py-2.5">
                <p className="text-xs font-bold uppercase tracking-wide text-slate-500">Items</p>
              </div>
              <div className="divide-y divide-slate-100">
                {selected.items.map((item) => (
                  <div key={item.id} className="flex items-center justify-between gap-3 px-4 py-2.5 text-sm">
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-ink">{item.product_name}</p>
                      <p className="text-[11px] text-slate-500">
                        {item.unit} × {item.quantity} @ {formatINR(item.unit_price_paise)}
                      </p>
                    </div>
                    <span className="shrink-0 font-bold text-ink">{formatINR(item.line_total_paise)}</span>
                  </div>
                ))}
              </div>
              <div className="flex items-center justify-between border-t border-slate-100 px-4 py-3">
                <span className="text-sm font-bold text-ink">Total payable</span>
                <span className="text-base font-extrabold text-ink">{formatINR(selected.total_paise)}</span>
              </div>
            </div>

            {/* Rider assignment */}
            <div className="rounded-2xl border border-slate-200 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-slate-500">
                  <Bike className="h-3.5 w-3.5 text-brand-600" /> Delivery partner
                </p>
                {selected.delivery?.partner_name ? (
                  <Badge tone="brand">{selected.delivery.partner_name}</Badge>
                ) : (
                  <Badge tone="amber">Not assigned</Badge>
                )}
              </div>
              {selected.delivery?.partner_name ? (
                <p className="mt-2 text-xs text-slate-500">
                  {selected.delivery.vehicle_type} · {selected.delivery.vehicle_number} · {selected.delivery.distance_km} km
                  {selected.delivery.otp ? ` · OTP ${selected.delivery.otp}` : ""}
                </p>
              ) : null}
              {selected.status !== "DELIVERED" && selected.status !== "CANCELLED" ? (
                <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                  <select
                    value={partnerId}
                    onChange={(event) => setPartnerId(event.target.value)}
                    className="h-10 flex-1 rounded-xl border border-slate-200 bg-white px-3 text-sm outline-none focus:border-brand-400"
                  >
                    <option value="">Choose an available rider…</option>
                    {availablePartners.map((partner) => (
                      <option key={partner.id} value={partner.id}>
                        {partner.name} · {partner.vehicle_type} · {partner.active_orders} active
                      </option>
                    ))}
                  </select>
                  <Button size="sm" disabled={!partnerId || working} onClick={() => void assign()}>
                    Assign rider
                  </Button>
                </div>
              ) : null}
            </div>

            {/* Workflow */}
            {NEXT_STATUS[selected.status]?.length ? (
              <div className="rounded-2xl border border-brand-200 bg-brand-50/50 p-4">
                <p className="text-xs font-bold uppercase tracking-wide text-brand-800">Next step</p>
                <input
                  value={note}
                  onChange={(event) => setNote(event.target.value)}
                  placeholder="Optional note for the customer timeline"
                  className="mt-2 h-10 w-full rounded-xl border border-brand-200 bg-white px-3 text-sm outline-none focus:border-brand-400"
                />
                <div className="mt-3 flex flex-wrap gap-2">
                  {NEXT_STATUS[selected.status].map((action) => (
                    <Button
                      key={action.status}
                      size="sm"
                      variant={action.status === "CANCELLED" ? "danger" : "primary"}
                      loading={working}
                      onClick={() => void transition(action.status)}
                    >
                      {action.status === "DELIVERED" ? <CheckCircle2 className="h-3.5 w-3.5" /> : null}
                      {action.label}
                    </Button>
                  ))}
                </div>
                {selected.status === "READY_FOR_PICKUP" && !selected.delivery ? (
                  <p className="mt-2 text-[11px] font-medium text-amber-700">
                    Assign a rider before dispatching this order.
                  </p>
                ) : null}
              </div>
            ) : null}

            {selected.refund_status === "REQUESTED" ? (
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-violet-200 bg-violet-50 p-4">
                <div>
                  <p className="text-sm font-bold text-violet-800">Refund requested</p>
                  <p className="text-xs text-violet-700">{formatINR(selected.total_paise)} to be returned to the customer.</p>
                </div>
                <Button size="sm" loading={working} onClick={() => void refund()}>
                  Process refund
                </Button>
              </div>
            ) : null}

            <div>
              <p className="mb-2 text-xs font-bold uppercase tracking-wide text-slate-500">Timeline</p>
              <div className="space-y-2">
                {[...selected.events].reverse().map((event) => (
                  <div key={event.id} className="flex gap-2.5">
                    <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-brand-500" />
                    <div>
                      <p className="text-xs font-semibold text-ink">{statusLabel(event.status)}</p>
                      <p className="text-[11px] text-slate-500">{event.note ?? "Status updated"}</p>
                      <p className="text-[10px] text-slate-400">{formatDate(event.created_at, true)}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="flex justify-end gap-2 border-t border-slate-100 pt-3">
              <Button variant="secondary" size="sm" onClick={() => void refreshSelected()}>
                <RefreshCcw className="h-3.5 w-3.5" /> Reload
              </Button>
              <Link href={`/orders/${selected.id}`} target="_blank">
                <Button variant="ghost" size="sm">
                  Customer view
                </Button>
              </Link>
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
  );
}

function InfoTile({ label, value, icon }: { label: string; value: string; icon: React.ReactNode }) {
  return (
    <div className="rounded-2xl bg-slate-50 px-3.5 py-3">
      <p className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide text-slate-400">
        {icon} {label}
      </p>
      <p className="mt-1 truncate text-sm font-bold text-ink">{value}</p>
    </div>
  );
}
