"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Package,
  RefreshCcw,
  ShoppingBag,
  Truck,
  XCircle,
} from "lucide-react";

import { useAuth, useCart, useToast } from "@/components/providers";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { EmptyState, PageLoader } from "@/components/ui/states";
import { Textarea } from "@/components/ui/input";
import { api, imageUrl } from "@/lib/api";
import { cn, formatDate, formatINR, statusLabel, statusTone } from "@/lib/format";
import type { Cart, Order, OrderList } from "@/lib/types";

const FILTERS = [
  { value: "all", label: "All orders" },
  { value: "active", label: "Active" },
  { value: "DELIVERED", label: "Delivered" },
  { value: "CANCELLED", label: "Cancelled" },
];

const ACTIVE = new Set(["PENDING", "CONFIRMED", "PACKING", "READY_FOR_PICKUP", "OUT_FOR_DELIVERY"]);

export default function OrdersPage() {
  const { user, loading: authLoading } = useAuth();
  const { refreshCart } = useCart();
  const { toast } = useToast();
  const router = useRouter();

  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState("all");
  const [cancelTarget, setCancelTarget] = useState<Order | null>(null);
  const [reason, setReason] = useState("Changed my mind");
  const [cancelling, setCancelling] = useState(false);
  const [reordering, setReordering] = useState<string | null>(null);

  const isCustomer = user?.role === "customer";

  useEffect(() => {
    if (authLoading) return;
    if (!isCustomer) {
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    api<OrderList>("/orders?page_size=50")
      .then((data) => {
        if (!cancelled) setOrders(data.items);
      })
      .catch(() => {
        if (!cancelled) setOrders([]);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [authLoading, isCustomer]);

  async function cancelOrder() {
    if (!cancelTarget) return;
    setCancelling(true);
    try {
      const updated = await api<Order>(`/orders/${cancelTarget.id}/cancel`, {
        method: "POST",
        body: { reason },
      });
      setOrders((prev) => prev.map((order) => (order.id === updated.id ? updated : order)));
      setCancelTarget(null);
      toast("Order cancelled");
    } catch (error) {
      toast(error instanceof Error ? error.message : "Could not cancel order", "error");
    } finally {
      setCancelling(false);
    }
  }

  async function reorder(order: Order) {
    setReordering(order.id);
    try {
      await api<Cart>(`/orders/${order.id}/reorder`, { method: "POST" });
      await refreshCart();
      toast("Items added back to your basket");
      router.push("/cart");
    } catch (error) {
      toast(error instanceof Error ? error.message : "Could not reorder", "error");
    } finally {
      setReordering(null);
    }
  }

  if (authLoading) return <PageLoader label="Loading your orders…" />;

  if (!isCustomer) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-16 text-center">
        <EmptyState
          icon={<Package className="h-10 w-10" />}
          title="Sign in to see your orders"
          description="Order history, live tracking and one-tap reorder are available to customers."
          action={
            <Link href="/login?next=/orders">
              <Button>Sign in</Button>
            </Link>
          }
        />
      </div>
    );
  }

  const visible = orders.filter((order) => {
    if (filter === "all") return true;
    if (filter === "active") return ACTIVE.has(order.status);
    return order.status === filter;
  });

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.18em] text-brand-600">Your account</p>
          <h1 className="mt-1 text-3xl font-extrabold tracking-tight text-ink">My orders</h1>
          <p className="mt-1 text-sm text-slate-500">
            Track live deliveries, download invoices, cancel or reorder in one tap.
          </p>
        </div>
        <Link href="/category/all">
          <Button variant="secondary">
            <ShoppingBag className="h-4 w-4" /> Shop again
          </Button>
        </Link>
      </div>

      <div className="mt-6 flex flex-wrap gap-2">
        {FILTERS.map((item) => {
          const count =
            item.value === "all"
              ? orders.length
              : item.value === "active"
                ? orders.filter((order) => ACTIVE.has(order.status)).length
                : orders.filter((order) => order.status === item.value).length;
          return (
            <button
              key={item.value}
              type="button"
              onClick={() => setFilter(item.value)}
              className={cn(
                "rounded-full border px-4 py-2 text-xs font-semibold transition",
                filter === item.value
                  ? "border-brand-500 bg-brand-600 text-white"
                  : "border-slate-200 bg-white text-slate-600 hover:border-brand-300",
              )}
            >
              {item.label} <span className="opacity-70">({count})</span>
            </button>
          );
        })}
      </div>

      {loading ? (
        <PageLoader label="Fetching your order history…" />
      ) : visible.length === 0 ? (
        <div className="mt-6">
          <EmptyState
            icon={<Package className="h-10 w-10" />}
            title={filter === "all" ? "No orders yet" : "Nothing in this tab"}
            description="When you place an order it will show up here with live tracking."
            action={
              <Link href="/category/all">
                <Button>Start shopping</Button>
              </Link>
            }
          />
        </div>
      ) : (
        <div className="mt-5 space-y-3">
          {visible.map((order) => {
            const canCancel = ["PENDING", "CONFIRMED", "PACKING"].includes(order.status);
            return (
              <div key={order.id} className="overflow-hidden rounded-3xl border border-slate-200/70 bg-white shadow-sm">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 bg-slate-50/60 px-4 py-3 sm:px-5">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className={cn("rounded-full px-2.5 py-1 text-[11px] font-bold ring-1 ring-inset", statusTone(order.status))}>
                      {statusLabel(order.status)}
                    </span>
                    <span className="text-sm font-bold text-ink">#{order.order_number}</span>
                    <span className="text-xs text-slate-400">{formatDate(order.created_at, true)}</span>
                  </div>
                  <span className="text-sm font-extrabold text-ink">{formatINR(order.total_paise)}</span>
                </div>

                <div className="grid gap-4 px-4 py-4 sm:px-5 lg:grid-cols-[1fr_auto] lg:items-center">
                  <div className="flex min-w-0 items-center gap-3">
                    <div className="flex -space-x-3">
                      {order.items.slice(0, 4).map((item) => (
                        <span
                          key={item.id}
                          className="grid h-12 w-12 place-items-center overflow-hidden rounded-2xl border-2 border-white bg-brand-50"
                          title={item.product_name}
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img src={imageUrl(item.image_url)} alt={item.product_name} className="h-full w-full object-cover" />
                        </span>
                      ))}
                    </div>
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-ink">
                        {order.items.map((item) => item.product_name).join(", ")}
                      </p>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {order.item_count} item{order.item_count === 1 ? "" : "s"} · {order.payment_method === "COD" ? "Cash on delivery" : "Paid online"}
                        {order.delivery?.partner_name ? ` · ${order.delivery.partner_name}` : ""}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {order.status === "OUT_FOR_DELIVERY" || order.status === "READY_FOR_PICKUP" ? (
                      <Link href={`/orders/${order.id}`}>
                        <Button size="sm">
                          <Truck className="h-3.5 w-3.5" /> Track live
                        </Button>
                      </Link>
                    ) : (
                      <Link href={`/orders/${order.id}`}>
                        <Button size="sm" variant="secondary">
                          View details <ArrowRight className="h-3.5 w-3.5" />
                        </Button>
                      </Link>
                    )}
                    {order.status === "DELIVERED" || order.status === "CANCELLED" ? (
                      <Button
                        size="sm"
                        variant="ghost"
                        loading={reordering === order.id}
                        onClick={() => void reorder(order)}
                      >
                        <RefreshCcw className="h-3.5 w-3.5" /> Reorder
                      </Button>
                    ) : null}
                    {canCancel ? (
                      <Button
                        size="sm"
                        variant="ghost"
                        className="text-rose-600 hover:bg-rose-50"
                        onClick={() => {
                          setCancelTarget(order);
                          setReason("Changed my mind");
                        }}
                      >
                        <XCircle className="h-3.5 w-3.5" /> Cancel
                      </Button>
                    ) : null}
                  </div>
                </div>

                {order.status === "OUT_FOR_DELIVERY" ? (
                  <div className="flex items-center gap-2 border-t border-brand-100 bg-brand-50/70 px-4 py-2 text-xs font-semibold text-brand-800 sm:px-5">
                    <span className="relative flex h-2 w-2">
                      <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-brand-500 opacity-75" />
                      <span className="relative inline-flex h-2 w-2 rounded-full bg-brand-600" />
                    </span>
                    Your rider is on the way — arriving in about {order.estimated_minutes} minutes.
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      )}

      <Modal
        open={Boolean(cancelTarget)}
        onClose={() => setCancelTarget(null)}
        title="Cancel this order?"
        description="If you've already paid, a refund will be initiated automatically."
        size="sm"
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setCancelTarget(null)}>Keep order</Button>
            <Button variant="danger" loading={cancelling} onClick={() => void cancelOrder()}>
              Cancel order
            </Button>
          </div>
        }
      >
        <div className="space-y-3">
          <p className="text-sm text-slate-600">
            Order <span className="font-semibold text-ink">#{cancelTarget?.order_number}</span> ·{" "}
            {cancelTarget ? formatINR(cancelTarget.total_paise) : ""}
          </p>
          <Textarea
            label="Reason"
            value={reason}
            onChange={(event) => setReason(event.target.value)}
            minLength={3}
            maxLength={400}
          />
        </div>
      </Modal>
    </div>
  );
}
