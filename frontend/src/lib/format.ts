import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatINR(paise: number, opts: { decimals?: boolean } = {}): string {
  const value = (paise ?? 0) / 100;
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: opts.decimals ? 2 : 0,
    maximumFractionDigits: opts.decimals ? 2 : 0,
  }).format(value);
}

export function formatNumber(value: number): string {
  return new Intl.NumberFormat("en-IN").format(value ?? 0);
}

export function formatDate(value: string | null | undefined, withTime = false): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("en-IN", {
    day: "numeric",
    month: "short",
    year: "numeric",
    ...(withTime ? { hour: "numeric", minute: "2-digit" } : {}),
  }).format(date);
}

export function formatTime(value: string | null | undefined): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return new Intl.DateTimeFormat("en-IN", { hour: "numeric", minute: "2-digit" }).format(date);
}

export function timeAgo(value: string | null | undefined): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  const diff = Math.max(0, Date.now() - date.getTime());
  const minutes = Math.floor(diff / 60000);
  if (minutes < 1) return "just now";
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours} hr ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days} day${days > 1 ? "s" : ""} ago`;
  return formatDate(value);
}

export const STATUS_FLOW = [
  "PENDING",
  "CONFIRMED",
  "PACKING",
  "READY_FOR_PICKUP",
  "OUT_FOR_DELIVERY",
  "DELIVERED",
] as const;

export function statusLabel(status: string): string {
  return (
    {
      PENDING: "Awaiting payment",
      CONFIRMED: "Confirmed",
      PACKING: "Packing",
      READY_FOR_PICKUP: "Ready for pickup",
      OUT_FOR_DELIVERY: "Out for delivery",
      DELIVERED: "Delivered",
      CANCELLED: "Cancelled",
      ASSIGNED: "Assigned",
      PICKED_UP: "Picked up",
      FAILED: "Failed",
      PAID: "Paid",
      REFUNDED: "Refunded",
      REQUESTED: "Refund requested",
    }[status] ?? status
  );
}

export function statusTone(status: string): string {
  switch (status) {
    case "DELIVERED":
    case "PAID":
      return "bg-brand-100 text-brand-800 ring-brand-200";
    case "CANCELLED":
    case "FAILED":
      return "bg-rose-100 text-rose-700 ring-rose-200";
    case "OUT_FOR_DELIVERY":
    case "PICKED_UP":
      return "bg-amber-100 text-amber-800 ring-amber-200";
    case "PENDING":
      return "bg-slate-100 text-slate-700 ring-slate-200";
    case "CONFIRMED":
    case "PACKING":
    case "READY_FOR_PICKUP":
      return "bg-sky-100 text-sky-800 ring-sky-200";
    case "REFUNDED":
    case "REQUESTED":
      return "bg-violet-100 text-violet-700 ring-violet-200";
    default:
      return "bg-slate-100 text-slate-700 ring-slate-200";
  }
}

export function discountPercent(price: number, mrp: number): number {
  if (!mrp || mrp <= price) return 0;
  return Math.round(((mrp - price) / mrp) * 100);
}

export function pct(value: number): string {
  return `${value > 0 ? "+" : ""}${value.toFixed(1)}%`;
}

export function todayISO(): string {
  return new Date().toISOString().slice(0, 10);
}
