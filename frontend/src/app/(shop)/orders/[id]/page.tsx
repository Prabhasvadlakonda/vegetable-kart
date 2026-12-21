"use client";

import { Suspense, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams, useSearchParams } from "next/navigation";
import {
  ArrowLeft,
  Bike,
  Check,
  CheckCircle2,
  Clock3,
  Copy,
  MapPin,
  Package,
  Phone,
  Printer,
  RefreshCcw,
  ShieldCheck,
  Truck,
  XCircle,
} from "lucide-react";

import { useAuth, useCart, useToast } from "@/components/providers";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Modal } from "@/components/ui/modal";
import { Textarea } from "@/components/ui/input";
import { PageLoader } from "@/components/ui/states";
import { api, imageUrl, wsUrl } from "@/lib/api";
import { cn, formatDate, formatINR, formatTime, statusLabel, statusTone } from "@/lib/format";
import type { Cart, Order } from "@/lib/types";

const FLOW = [
  { status: "CONFIRMED", label: "Confirmed", note: "We've received your order", icon: CheckCircle2 },
  { status: "PACKING", label: "Packing", note: "Fresh items being packed", icon: Package },
  { status: "READY_FOR_PICKUP", label: "Ready", note: "Packed, waiting for rider", icon: ShieldCheck },
  { status: "OUT_FOR_DELIVERY", label: "On the way", note: "Rider picked up your order", icon: Bike },
  { status: "DELIVERED", label: "Delivered", note: "Handed over with OTP", icon: CheckCircle2 },
];

export default function OrderDetailPage() {
  return (
    <Suspense fallback={<PageLoader />}>
      <OrderDetailInner />
    </Suspense>
  );
}

function OrderDetailInner() {
  const params = useParams<{ id: string }>();
  const searchParams = useSearchParams();
  const id = params.id;
  const placed = searchParams.get("placed") === "1";
  const { user, loading: authLoading } = useAuth();
  const { refreshCart } = useCart();
  const { toast } = useToast();

  const [order, setOrder] = useState<Order | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [live, setLive] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [reason, setReason] = useState("Changed my mind");
  const [cancelling, setCancelling] = useState(false);
  const [reordering, setReordering] = useState(false);

  const load = useCallback(
    async (initial = false) => {
      try {
        const data = await api<Order>(`/orders/${id}`);
        setOrder(data);
        setError(null);
      } catch (err) {
        if (initial) setError(err instanceof Error ? err.message : "Could not load order");
      } finally {
        if (initial) setLoading(false);
      }
    },
    [id],
  );

  useEffect(() => {
    if (authLoading) return;
    if (user?.role !== "customer") {
      setLoading(false);
      return;
    }
    void load(true);

    let socket: WebSocket | null = null;
    let poll: number | null = null;
    try {
      socket = new WebSocket(wsUrl(`/ws/orders/${id}`));
      socket.onopen = () => setLive(true);
      socket.onclose = () => setLive(false);
      socket.onerror = () => setLive(false);
      socket.onmessage = (event) => {
        try {
          const payload = JSON.parse(event.data) as { type?: string };
          if (payload.type === "order.updated") void load(false);
        } catch {
          /* ignore malformed frames */
        }
      };
    } catch {
      setLive(false);
    }

    poll = window.setInterval(() => void load(false), 20000);
    return () => {
      socket?.close();
      if (poll) window.clearInterval(poll);
    };
  }, [id, authLoading, user, load]);

  async function cancelOrder() {
    if (!order) return;
    setCancelling(true);
    try {
      const updated = await api<Order>(`/orders/${order.id}/cancel`, {
        method: "POST",
        body: { reason },
      });
      setOrder(updated);
      setCancelOpen(false);
      toast("Order cancelled");
    } catch (err) {
      toast(err instanceof Error ? err.message : "Could not cancel order", "error");
    } finally {
      setCancelling(false);
    }
  }

  async function reorder() {
    if (!order) return;
    setReordering(true);
    try {
      await api<Cart>(`/orders/${order.id}/reorder`, { method: "POST" });
      await refreshCart();
      toast("Items added back to your basket");
      window.location.href = "/cart";
    } catch (err) {
      toast(err instanceof Error ? err.message : "Could not reorder", "error");
    } finally {
      setReordering(false);
    }
  }

  async function copyOtp() {
    if (!order?.delivery?.otp) return;
    try {
      await navigator.clipboard.writeText(order.delivery.otp);
      toast("OTP copied");
    } catch {
      toast(`Your OTP is ${order.delivery.otp}`, "info");
    }
  }

  if (authLoading || loading) return <PageLoader label="Loading order details…" />;

  if (user?.role !== "customer") {
    return (
      <div className="mx-auto max-w-2xl px-4 py-20 text-center">
        <h1 className="text-2xl font-bold text-ink">Sign in to view this order</h1>
        <Link href={`/login?next=/orders/${id}`}>
          <Button className="mt-5">Sign in</Button>
        </Link>
      </div>
    );
  }

  if (error || !order) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-20 text-center">
        <h1 className="text-2xl font-bold text-ink">Order not found</h1>
        <p className="mt-2 text-sm text-slate-500">{error}</p>
        <Link href="/orders">
          <Button className="mt-5" variant="secondary">Back to orders</Button>
        </Link>
      </div>
    );
  }

  const cancelled = order.status === "CANCELLED";
  const currentIndex = FLOW.findIndex((step) => step.status === order.status);
  const canCancel = ["PENDING", "CONFIRMED", "PACKING"].includes(order.status);
  const canReorder = ["DELIVERED", "CANCELLED"].includes(order.status);
  const showOtp =
    Boolean(order.delivery?.otp) &&
    ["READY_FOR_PICKUP", "OUT_FOR_DELIVERY"].includes(order.status);
  const mapQuery = encodeURIComponent(
    [order.line1, order.line2, order.landmark, order.city, order.pincode].filter(Boolean).join(", "),
  );

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <Link href="/orders" className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-brand-700">
        <ArrowLeft className="h-3.5 w-3.5" /> All orders
      </Link>

      {placed ? (
        <div className="mt-4 flex items-start gap-3 rounded-3xl border border-brand-200 bg-brand-50 p-4">
          <CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0 text-brand-600" />
          <div>
            <p className="text-sm font-bold text-brand-900">Order placed successfully!</p>
            <p className="mt-0.5 text-xs text-brand-800">
              We&apos;re packing your order now. You&apos;ll get live updates as it moves.
            </p>
          </div>
        </div>
      ) : null}

      <div className="mt-4 flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-3xl font-extrabold tracking-tight text-ink">#{order.order_number}</h1>
            <span className={cn("rounded-full px-3 py-1 text-xs font-bold ring-1 ring-inset", statusTone(order.status))}>
              {statusLabel(order.status)}
            </span>
            {live ? (
              <span className="inline-flex items-center gap-1 rounded-full bg-brand-100 px-2 py-1 text-[10px] font-bold text-brand-700">
                <span className="relative flex h-1.5 w-1.5">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-brand-500 opacity-75" />
                  <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-brand-600" />
                </span>
                Live
              </span>
            ) : null}
          </div>
          <p className="mt-1 text-sm text-slate-500">
            Placed {formatDate(order.created_at, true)} · {order.item_count} item{order.item_count === 1 ? "" : "s"} ·{" "}
            {formatINR(order.total_paise)}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" size="sm" onClick={() => window.print()}>
            <Printer className="h-3.5 w-3.5" /> Invoice
          </Button>
          {canReorder ? (
            <Button variant="secondary" size="sm" loading={reordering} onClick={() => void reorder()}>
              <RefreshCcw className="h-3.5 w-3.5" /> Reorder
            </Button>
          ) : null}
          {canCancel ? (
            <Button variant="ghost" size="sm" className="text-rose-600 hover:bg-rose-50" onClick={() => setCancelOpen(true)}>
              <XCircle className="h-3.5 w-3.5" /> Cancel order
            </Button>
          ) : null}
        </div>
      </div>

      <div className="mt-6 grid gap-5 lg:grid-cols-[1.4fr_0.9fr]">
        <div className="space-y-4">
          {/* Tracking */}
          <section className="rounded-3xl border border-slate-200/70 bg-white p-5 shadow-sm sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 text-lg font-bold text-ink">
                <Truck className="h-5 w-5 text-brand-600" /> Live tracking
              </h2>
              <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500">
                <Clock3 className="h-3.5 w-3.5" />
                {order.status === "DELIVERED"
                  ? `Delivered ${formatTime(order.delivered_at)}`
                  : cancelled
                    ? "Order cancelled"
                    : `ETA ${order.estimated_minutes} min`}
              </span>
            </div>

            {cancelled ? (
              <div className="mt-4 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
                <p className="font-semibold">This order was cancelled.</p>
                {order.cancellation_reason ? <p className="mt-1 text-xs">Reason: {order.cancellation_reason}</p> : null}
                {order.refund_status === "REQUESTED" ? (
                  <p className="mt-1 text-xs">Your refund is being processed.</p>
                ) : null}
              </div>
            ) : (
              <>
                <div className="mt-5 space-y-0">
                  {FLOW.map((step, index) => {
                    const done = currentIndex >= index;
                    const current = currentIndex === index;
                    const Icon = step.icon;
                    const event = order.events.find((item) => item.status === step.status);
                    return (
                      <div key={step.status} className="relative flex gap-3 pb-5 last:pb-0">
                        {index < FLOW.length - 1 ? (
                          <span
                            className={cn(
                              "absolute left-[15px] top-8 h-full w-0.5",
                              currentIndex > index ? "bg-brand-500" : "bg-slate-200",
                            )}
                          />
                        ) : null}
                        <span
                          className={cn(
                            "relative z-10 grid h-8 w-8 shrink-0 place-items-center rounded-full ring-4",
                            done ? "bg-brand-600 text-white ring-brand-100" : "bg-white text-slate-400 ring-slate-100",
                            current && "animate-pulse",
                          )}
                        >
                          <Icon className="h-4 w-4" />
                        </span>
                        <div className="min-w-0 pt-0.5">
                          <p className={cn("text-sm font-bold", done ? "text-ink" : "text-slate-400")}>
                            {step.label}
                          </p>
                          <p className={cn("text-xs", done ? "text-slate-500" : "text-slate-300")}>
                            {event?.note ?? step.note}
                          </p>
                          {event ? (
                            <p className="mt-0.5 text-[10px] text-slate-400">{formatTime(event.created_at)}</p>
                          ) : null}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {order.status === "OUT_FOR_DELIVERY" ? (
                  <div className="mt-2 rounded-2xl bg-gradient-to-br from-brand-700 to-ink p-4 text-white">
                    <div className="flex items-center gap-2 text-xs font-semibold text-lime">
                      <Bike className="h-4 w-4" /> Your rider is on the way
                    </div>
                    <p className="mt-1 text-sm text-white/80">
                      Arriving in about {order.estimated_minutes} minutes at {order.line1}.
                    </p>
                    <a
                      href={`https://www.google.com/maps/search/?api=1&query=${mapQuery}`}
                      target="_blank"
                      rel="noreferrer"
                      className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1.5 text-xs font-semibold backdrop-blur transition hover:bg-white/25"
                    >
                      <MapPin className="h-3.5 w-3.5" /> View route on map
                    </a>
                  </div>
                ) : null}
              </>
            )}

            {order.delivery?.partner_name && !cancelled ? (
              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5">
                <div className="flex items-center gap-3">
                  <span className="grid h-10 w-10 place-items-center rounded-full bg-brand-600 text-sm font-bold text-white">
                    {order.delivery.partner_name.slice(0, 1)}
                  </span>
                  <div>
                    <p className="text-sm font-bold text-ink">{order.delivery.partner_name}</p>
                    <p className="text-xs text-slate-500">
                      {order.delivery.vehicle_type} · {order.delivery.vehicle_number} · {order.delivery.distance_km} km away
                    </p>
                  </div>
                </div>
                {order.delivery.partner_phone ? (
                  <a href={`tel:${order.delivery.partner_phone}`}>
                    <Button size="sm" variant="secondary">
                      <Phone className="h-3.5 w-3.5" /> Call rider
                    </Button>
                  </a>
                ) : null}
              </div>
            ) : null}

            {showOtp ? (
              <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4">
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wide text-amber-700">Handover OTP</p>
                  <p className="mt-0.5 text-xs text-amber-700/80">Share this with the rider at delivery.</p>
                </div>
                <button
                  type="button"
                  onClick={() => void copyOtp()}
                  className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2 text-xl font-extrabold tracking-[0.3em] text-ink shadow-sm"
                >
                  {order.delivery?.otp}
                  <Copy className="h-3.5 w-3.5 text-slate-400" />
                </button>
              </div>
            ) : null}
          </section>

          {/* Items */}
          <section className="rounded-3xl border border-slate-200/70 bg-white p-5 shadow-sm sm:p-6">
            <h2 className="text-lg font-bold text-ink">Items in this order</h2>
            <div className="mt-4 space-y-3">
              {order.items.map((item) => (
                <div key={item.id} className="flex items-center gap-3">
                  <span className="h-14 w-14 shrink-0 overflow-hidden rounded-xl bg-brand-50">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img src={imageUrl(item.image_url)} alt={item.product_name} className="h-full w-full object-cover" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <Link href={`/product/${item.product_slug}`} className="block truncate text-sm font-semibold text-ink hover:text-brand-700">
                      {item.product_name}
                    </Link>
                    <p className="text-xs text-slate-500">
                      {item.unit} · Qty {item.quantity} · {formatINR(item.unit_price_paise)} each
                    </p>
                  </div>
                  <span className="text-sm font-bold text-ink">{formatINR(item.line_total_paise)}</span>
                </div>
              ))}
            </div>

            <div className="mt-5 space-y-2 border-t border-slate-100 pt-4 text-sm">
              <BillRow label="Subtotal" value={formatINR(order.subtotal_paise)} />
              {order.discount_paise > 0 ? (
                <BillRow label={`Coupon ${order.coupon_code ?? ""}`} value={`− ${formatINR(order.discount_paise)}`} tone="brand" />
              ) : null}
              <BillRow label="Delivery" value={order.delivery_fee_paise === 0 ? "Free" : formatINR(order.delivery_fee_paise)} />
              <BillRow label="Packaging" value={formatINR(order.packaging_fee_paise)} />
              <BillRow label="GST (included)" value={formatINR(order.gst_paise)} muted />
              <div className="flex items-center justify-between border-t border-slate-100 pt-3">
                <span className="font-bold text-ink">Total</span>
                <span className="text-lg font-extrabold text-ink">{formatINR(order.total_paise)}</span>
              </div>
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <Badge tone={order.payment_status === "PAID" ? "brand" : order.payment_status === "REFUNDED" ? "violet" : "slate"}>
                  {statusLabel(order.payment_status)}
                </Badge>
                <span className="text-xs text-slate-500">
                  {order.payment_method === "COD" ? "Cash on delivery" : "Razorpay online"}
                </span>
                {order.refund_status !== "NONE" ? (
                  <Badge tone="violet">Refund {statusLabel(order.refund_status).toLowerCase()}</Badge>
                ) : null}
              </div>
            </div>
          </section>
        </div>

        {/* Right column */}
        <div className="space-y-4">
          <section className="rounded-3xl border border-slate-200/70 bg-white p-5 shadow-sm">
            <h2 className="flex items-center gap-2 text-base font-bold text-ink">
              <MapPin className="h-4 w-4 text-brand-600" /> Delivery address
            </h2>
            <p className="mt-3 text-sm font-semibold text-ink">{order.recipient_name}</p>
            <p className="mt-1 text-xs leading-relaxed text-slate-500">
              {[order.line1, order.line2, order.landmark].filter(Boolean).join(", ")}
              <br />
              {order.city}, {order.state} — {order.pincode}
            </p>
            <p className="mt-2 text-xs font-medium text-slate-600">{order.phone}</p>
            {order.delivery_instructions ? (
              <p className="mt-3 rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-800">
                “{order.delivery_instructions}”
              </p>
            ) : null}
            <a
              href={`https://www.google.com/maps/search/?api=1&query=${mapQuery}`}
              target="_blank"
              rel="noreferrer"
              className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold text-brand-700 hover:underline"
            >
              <MapPin className="h-3.5 w-3.5" /> Open in Maps
            </a>
          </section>

          <section className="rounded-3xl border border-slate-200/70 bg-white p-5 shadow-sm">
            <h2 className="text-base font-bold text-ink">Order activity</h2>
            <div className="mt-3 space-y-3">
              {order.events.length === 0 ? (
                <p className="text-xs text-slate-500">Updates will appear here.</p>
              ) : (
                [...order.events].reverse().map((event) => (
                  <div key={event.id} className="flex gap-2.5">
                    <span className="mt-1 h-2 w-2 shrink-0 rounded-full bg-brand-500" />
                    <div>
                      <p className="text-xs font-semibold text-ink">{statusLabel(event.status)}</p>
                      <p className="text-[11px] text-slate-500">{event.note ?? "Status updated"}</p>
                      <p className="text-[10px] text-slate-400">{formatDate(event.created_at, true)}</p>
                    </div>
                  </div>
                ))
              )}
            </div>
          </section>

          <section className="rounded-3xl border border-slate-200/70 bg-white p-5 shadow-sm">
            <h2 className="text-base font-bold text-ink">Need help?</h2>
            <p className="mt-1 text-xs text-slate-500">
              Something wrong with this order? We&apos;re one message away.
            </p>
            <div className="mt-3 space-y-2 text-xs">
              <a href="tel:+919381583968" className="flex items-center gap-2 font-semibold text-brand-700">
                <Phone className="h-3.5 w-3.5" /> +91 93815 83968
              </a>
              <a href="mailto:prabhasvadlakonda59@gmail.com" className="flex items-center gap-2 break-all font-semibold text-brand-700">
                <Check className="h-3.5 w-3.5 shrink-0" /> prabhasvadlakonda59@gmail.com
              </a>
            </div>
          </section>
        </div>
      </div>

      <Modal
        open={cancelOpen}
        onClose={() => setCancelOpen(false)}
        title="Cancel this order?"
        description="If you've already paid, a refund will be initiated automatically."
        size="sm"
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setCancelOpen(false)}>Keep order</Button>
            <Button variant="danger" loading={cancelling} onClick={() => void cancelOrder()}>
              Cancel order
            </Button>
          </div>
        }
      >
        <Textarea
          label="Reason"
          value={reason}
          onChange={(event) => setReason(event.target.value)}
          minLength={3}
          maxLength={400}
        />
      </Modal>
    </div>
  );
}

function BillRow({
  label,
  value,
  tone,
  muted,
}: {
  label: string;
  value: string;
  tone?: "brand";
  muted?: boolean;
}) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className={cn("text-slate-500", muted && "text-slate-400")}>{label}</span>
      <span className={cn("font-semibold", tone === "brand" ? "text-brand-700" : muted ? "text-slate-400" : "text-ink")}>{value}</span>
    </div>
  );
}
