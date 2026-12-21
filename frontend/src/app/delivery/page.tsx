"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  Bike,
  CalendarCheck,
  CheckCircle2,
  Clock3,
  IndianRupee,
  MapPin,
  Package,
  RefreshCcw,
  Star,
  Truck,
  Wallet,
} from "lucide-react";

import { useToast } from "@/components/providers";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { EmptyState, PageLoader } from "@/components/ui/states";
import { api } from "@/lib/api";
import { cn, formatDate, formatINR, statusLabel, statusTone } from "@/lib/format";
import type { DeliveryEarnings, DeliveryProfile, Order } from "@/lib/types";

export default function DeliveryDashboardPage() {
  const { toast } = useToast();
  const [profile, setProfile] = useState<DeliveryProfile | null>(null);
  const [activeOrders, setActiveOrders] = useState<Order[]>([]);
  const [history, setHistory] = useState<Order[]>([]);
  const [earnings, setEarnings] = useState<DeliveryEarnings | null>(null);
  const [loading, setLoading] = useState(true);
  const [toggling, setToggling] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [tab, setTab] = useState<"active" | "history">("active");

  const load = useCallback(async (soft = false) => {
    if (soft) setRefreshing(true);
    try {
      const [profileData, activeData, historyData, earningsData] = await Promise.all([
        api<DeliveryProfile>("/delivery/profile"),
        api<Order[]>("/delivery/orders?scope=active"),
        api<Order[]>("/delivery/orders?scope=history").catch(() => []),
        api<DeliveryEarnings>("/delivery/earnings"),
      ]);
      setProfile(profileData);
      setActiveOrders(activeData);
      setHistory(historyData);
      setEarnings(earningsData);
    } catch (error) {
      toast(error instanceof Error ? error.message : "Could not load your shift", "error");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [toast]);

  useEffect(() => {
    void load();
  }, [load]);

  async function toggleAvailability() {
    if (!profile) return;
    setToggling(true);
    try {
      const updated = await api<{ is_available: boolean }>("/delivery/availability", {
        method: "PATCH",
        body: { is_available: !profile.is_available },
      });
      setProfile({ ...profile, is_available: updated.is_available });
      toast(updated.is_available ? "You're online and ready for deliveries" : "You're offline — no new assignments");
    } catch (error) {
      toast(error instanceof Error ? error.message : "Could not update availability", "error");
    } finally {
      setToggling(false);
    }
  }

  if (loading || !profile) return <PageLoader label="Loading your shift…" />;

  const orders = tab === "active" ? activeOrders : history;

  return (
    <div className="space-y-4">
      {/* Availability hero */}
      <section
        className={cn(
          "relative overflow-hidden rounded-4xl p-5 text-white shadow-lift sm:p-6",
          profile.is_available
            ? "bg-gradient-to-br from-brand-700 via-brand-800 to-ink"
            : "bg-gradient-to-br from-slate-700 via-slate-800 to-ink",
        )}
      >
        <div className="absolute -right-10 -top-10 h-40 w-40 rounded-full bg-lime/20 blur-2xl" />
        <div className="relative flex items-start justify-between gap-4">
          <div>
            <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-lime">
              {profile.is_available ? "You're online" : "You're offline"}
            </p>
            <h1 className="mt-1 text-2xl font-extrabold tracking-tight">Hi {profile.name.split(" ")[0]} 👋</h1>
            <p className="mt-1 max-w-xs text-sm text-white/70">
              {profile.is_available
                ? "New deliveries will be assigned to you automatically."
                : "Go online to start receiving delivery assignments."}
            </p>
          </div>
          <button
            type="button"
            onClick={() => void toggleAvailability()}
            disabled={toggling}
            aria-pressed={profile.is_available}
            className={cn(
              "relative h-9 w-16 shrink-0 rounded-full transition disabled:opacity-60",
              profile.is_available ? "bg-lime" : "bg-white/25",
            )}
          >
            <span
              className={cn(
                "absolute top-1 h-7 w-7 rounded-full bg-white shadow transition-all",
                profile.is_available ? "left-8" : "left-1",
              )}
            />
          </button>
        </div>

        <div className="relative mt-5 flex flex-wrap items-center gap-3 text-xs text-white/75">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-1">
            <Bike className="h-3.5 w-3.5" /> {profile.vehicle_type}
            {profile.vehicle_number ? ` · ${profile.vehicle_number}` : ""}
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-1">
            <Star className="h-3.5 w-3.5 fill-amber-300 text-amber-300" /> {profile.rating.toFixed(1)} rating
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-1">
            <CheckCircle2 className="h-3.5 w-3.5" /> {profile.total_deliveries} deliveries
          </span>
        </div>
      </section>

      {/* Earnings strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat icon={<Wallet className="h-4 w-4" />} label="Today" value={formatINR(earnings?.today_paise ?? 0)} tone="brand" />
        <Stat icon={<IndianRupee className="h-4 w-4" />} label="This week" value={formatINR(earnings?.week_paise ?? 0)} tone="sky" />
        <Stat icon={<Package className="h-4 w-4" />} label="Active" value={String(earnings?.active_deliveries ?? activeOrders.length)} tone="amber" />
        <Stat icon={<CalendarCheck className="h-4 w-4" />} label="Completed" value={String(earnings?.completed_deliveries ?? profile.total_deliveries)} tone="slate" />
      </div>

      {/* Tabs */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex gap-1 rounded-full bg-white p-1 shadow-sm ring-1 ring-slate-200">
          {[
            { value: "active", label: `Active (${activeOrders.length})` },
            { value: "history", label: "History" },
          ].map((item) => (
            <button
              key={item.value}
              type="button"
              onClick={() => setTab(item.value as typeof tab)}
              className={cn(
                "rounded-full px-4 py-1.5 text-xs font-bold transition",
                tab === item.value ? "bg-brand-600 text-white" : "text-slate-600 hover:bg-slate-100",
              )}
            >
              {item.label}
            </button>
          ))}
        </div>
        <Button variant="secondary" size="sm" loading={refreshing} onClick={() => void load(true)}>
          <RefreshCcw className="h-3.5 w-3.5" /> Refresh
        </Button>
      </div>

      {orders.length === 0 ? (
        <EmptyState
          icon={<Truck className="h-9 w-9" />}
          title={tab === "active" ? "No active deliveries" : "No completed deliveries yet"}
          description={
            tab === "active"
              ? profile.is_available
                ? "You're online — stay nearby, new orders will appear here."
                : "Go online to receive your next assignment."
              : "Your completed deliveries and earnings will appear here."
          }
        />
      ) : (
        <div className="space-y-3">
          {orders.map((order) => {
            const actionable = ["READY_FOR_PICKUP", "OUT_FOR_DELIVERY"].includes(order.status);
            return (
              <div key={order.id} className="overflow-hidden rounded-3xl border border-slate-200/70 bg-white shadow-card">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/70 px-4 py-2.5">
                  <div className="flex items-center gap-2">
                    <span className={cn("rounded-full px-2.5 py-1 text-[11px] font-bold ring-1 ring-inset", statusTone(order.status))}>
                      {statusLabel(order.status)}
                    </span>
                    <span className="text-sm font-bold text-ink">#{order.order_number}</span>
                  </div>
                  <span className="text-xs font-semibold text-slate-500">{formatDate(order.created_at, true)}</span>
                </div>

                <div className="px-4 py-3.5">
                  <div className="flex items-start gap-3">
                    <span className="mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-700">
                      <MapPin className="h-4 w-4" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-bold text-ink">{order.recipient_name}</p>
                      <p className="mt-0.5 text-xs leading-relaxed text-slate-500">
                        {[order.line1, order.line2, order.landmark].filter(Boolean).join(", ")}
                        <br />
                        {order.city} — {order.pincode}
                      </p>
                    </div>
                    <span className="shrink-0 text-right">
                      <span className="block text-sm font-extrabold text-ink">{formatINR(order.total_paise)}</span>
                      <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-400">
                        {order.payment_method === "COD" ? "Collect cash" : "Prepaid"}
                      </span>
                    </span>
                  </div>

                  <div className="mt-3 flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
                    <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-1">
                      <Package className="h-3 w-3" /> {order.item_count} items
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-1">
                      <Clock3 className="h-3 w-3" /> ETA {order.estimated_minutes} min
                    </span>
                    {order.warehouse_name ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-1">
                        Pickup: {order.warehouse_name}
                      </span>
                    ) : null}
                  </div>

                  {order.delivery_instructions ? (
                    <p className="mt-2 rounded-xl bg-amber-50 px-3 py-2 text-[11px] text-amber-800">
                      “{order.delivery_instructions}”
                    </p>
                  ) : null}

                  <div className="mt-3 flex flex-wrap items-center gap-2">
                    {actionable ? (
                      <Link href={`/delivery/orders/${order.id}`} className="flex-1 sm:flex-none">
                        <Button size="sm" className="w-full">
                          {order.status === "READY_FOR_PICKUP" ? "Pick up order" : "Complete delivery"}
                          <ArrowRight className="h-3.5 w-3.5" />
                        </Button>
                      </Link>
                    ) : (
                      <Link href={`/delivery/orders/${order.id}`} className="flex-1 sm:flex-none">
                        <Button size="sm" variant="secondary" className="w-full">
                          View details
                        </Button>
                      </Link>
                    )}
                    <a href={`tel:${order.phone}`}>
                      <Button size="sm" variant="secondary">
                        Call customer
                      </Button>
                    </a>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      <div className="flex items-center justify-between rounded-3xl border border-slate-200/70 bg-white p-4 shadow-sm">
        <div className="flex items-center gap-3">
          <span className="grid h-10 w-10 place-items-center rounded-xl bg-brand-100 text-brand-700">
            <IndianRupee className="h-4 w-4" />
          </span>
          <div>
            <p className="text-sm font-bold text-ink">Lifetime earnings</p>
            <p className="text-[11px] text-slate-500">Paid out every Monday</p>
          </div>
        </div>
        <div className="text-right">
          <p className="text-lg font-extrabold text-ink">{formatINR(profile.earnings_paise)}</p>
          <Link href="/delivery/earnings" className="text-[11px] font-semibold text-brand-700 hover:underline">
            View payouts
          </Link>
        </div>
      </div>
    </div>
  );
}

function Stat({
  icon,
  label,
  value,
  tone,
}: {
  icon: React.ReactNode;
  label: string;
  value: string;
  tone: "brand" | "sky" | "amber" | "slate";
}) {
  const tones: Record<string, string> = {
    brand: "bg-brand-100 text-brand-700",
    sky: "bg-sky-100 text-sky-700",
    amber: "bg-amber-100 text-amber-700",
    slate: "bg-slate-100 text-slate-600",
  };
  return (
    <div className="rounded-2xl border border-slate-200/70 bg-white p-3.5 shadow-sm">
      <span className={cn("grid h-8 w-8 place-items-center rounded-lg", tones[tone])}>{icon}</span>
      <p className="mt-2 text-[10px] font-semibold uppercase tracking-wide text-slate-400">{label}</p>
      <p className="text-base font-extrabold text-ink">{value}</p>
    </div>
  );
}
