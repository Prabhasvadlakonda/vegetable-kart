"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Bell,
  Check,
  LogOut,
  MapPin,
  Pencil,
  Plus,
  Trash2,
  UserRound,
} from "lucide-react";

import { useAuth, useToast } from "@/components/providers";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { EmptyState, PageLoader } from "@/components/ui/states";
import { api } from "@/lib/api";
import { cn, formatDate, timeAgo } from "@/lib/format";
import type { Address, Me, Notification } from "@/lib/types";

const emptyAddress = {
  label: "Home",
  recipient_name: "",
  phone: "",
  line1: "",
  line2: "",
  landmark: "",
  city: "Hyderabad",
  state: "Telangana",
  pincode: "500032",
  is_default: false,
};

export default function AccountPage() {
  const { user, loading, refresh, logout } = useAuth();
  const { toast } = useToast();
  const router = useRouter();

  const [tab, setTab] = useState<"profile" | "addresses" | "notifications">("profile");
  const [me, setMe] = useState<Me | null>(null);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [saving, setSaving] = useState(false);

  const [addressOpen, setAddressOpen] = useState(false);
  const [editing, setEditing] = useState<Address | null>(null);
  const [form, setForm] = useState({ ...emptyAddress });
  const [savingAddress, setSavingAddress] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Address | null>(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (loading) return;
    if (!user) {
      router.replace("/login?next=/account");
      return;
    }
    if (user.role !== "customer") {
      router.replace(user.role === "admin" ? "/admin" : "/delivery");
      return;
    }
    setMe(user);
    setName(user.name);
    setPhone(user.phone ?? "");
    api<Notification[]>("/notifications").then(setNotifications).catch(() => setNotifications([]));
  }, [user, loading, router]);

  async function saveProfile(event: React.FormEvent) {
    event.preventDefault();
    setSaving(true);
    try {
      const updated = await api<Me>("/auth/me", {
        method: "PATCH",
        body: { name, phone: phone || null },
      });
      setMe(updated);
      await refresh();
      toast("Profile updated");
    } catch (error) {
      toast(error instanceof Error ? error.message : "Could not update profile", "error");
    } finally {
      setSaving(false);
    }
  }

  function openNewAddress() {
    setEditing(null);
    setForm({ ...emptyAddress, recipient_name: me?.name ?? "", phone: me?.phone ?? "" });
    setFormError(null);
    setAddressOpen(true);
  }

  function openEditAddress(address: Address) {
    setEditing(address);
    setForm({
      label: address.label,
      recipient_name: address.recipient_name,
      phone: address.phone,
      line1: address.line1,
      line2: address.line2 ?? "",
      landmark: address.landmark ?? "",
      city: address.city,
      state: address.state,
      pincode: address.pincode,
      is_default: address.is_default,
    });
    setFormError(null);
    setAddressOpen(true);
  }

  async function saveAddress(event: React.FormEvent) {
    event.preventDefault();
    setSavingAddress(true);
    setFormError(null);
    try {
      const body = {
        ...form,
        line2: form.line2 || null,
        landmark: form.landmark || null,
        phone: form.phone.replace(/\D/g, "").slice(0, 10) || form.phone,
        pincode: form.pincode.replace(/\D/g, "").slice(0, 6),
      };
      if (editing) {
        await api(`/auth/addresses/${editing.id}`, { method: "PATCH", body });
      } else {
        await api("/auth/addresses", { method: "POST", body });
      }
      await refresh();
      const updated = await api<Me>("/auth/me");
      setMe(updated);
      setAddressOpen(false);
      toast(editing ? "Address updated" : "Address added");
    } catch (error) {
      setFormError(error instanceof Error ? error.message : "Could not save address");
    } finally {
      setSavingAddress(false);
    }
  }

  async function deleteAddress() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api(`/auth/addresses/${deleteTarget.id}`, { method: "DELETE" });
      await refresh();
      const updated = await api<Me>("/auth/me");
      setMe(updated);
      setDeleteTarget(null);
      toast("Address removed");
    } catch (error) {
      toast(error instanceof Error ? error.message : "Could not remove address", "error");
    } finally {
      setDeleting(false);
    }
  }

  async function markRead(notification: Notification) {
    if (notification.is_read) return;
    try {
      await api(`/notifications/${notification.id}/read`, { method: "POST" });
      setNotifications((prev) =>
        prev.map((item) => (item.id === notification.id ? { ...item, is_read: true } : item)),
      );
    } catch {
      /* ignore */
    }
  }

  async function markAllRead() {
    try {
      await api("/notifications/read-all", { method: "POST" });
      setNotifications((prev) => prev.map((item) => ({ ...item, is_read: true })));
      toast("All notifications marked as read");
    } catch (error) {
      toast(error instanceof Error ? error.message : "Could not update notifications", "error");
    }
  }

  async function handleLogout() {
    await logout();
    router.push("/");
  }

  if (loading || !me) return <PageLoader label="Loading your account…" />;

  const unread = notifications.filter((item) => !item.is_read).length;

  return (
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <span className="grid h-14 w-14 place-items-center rounded-2xl bg-brand-600 text-xl font-extrabold text-white">
            {me.name.slice(0, 1).toUpperCase()}
          </span>
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight text-ink">{me.name}</h1>
            <p className="text-sm text-slate-500">{me.email}</p>
          </div>
        </div>
        <Button variant="secondary" onClick={() => void handleLogout()}>
          <LogOut className="h-4 w-4" /> Sign out
        </Button>
      </div>

      <div className="mt-6 flex flex-wrap gap-2">
        {[
          { value: "profile", label: "Profile", icon: UserRound },
          { value: "addresses", label: "Addresses", icon: MapPin },
          { value: "notifications", label: `Notifications${unread ? ` (${unread})` : ""}`, icon: Bell },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.value}
              type="button"
              onClick={() => setTab(item.value as typeof tab)}
              className={cn(
                "inline-flex items-center gap-2 rounded-full border px-4 py-2 text-xs font-semibold transition",
                tab === item.value
                  ? "border-brand-500 bg-brand-600 text-white"
                  : "border-slate-200 bg-white text-slate-600 hover:border-brand-300",
              )}
            >
              <Icon className="h-3.5 w-3.5" /> {item.label}
            </button>
          );
        })}
      </div>

      {tab === "profile" ? (
        <div className="mt-5 grid gap-5 lg:grid-cols-[1.2fr_0.8fr]">
          <form onSubmit={saveProfile} className="rounded-3xl border border-slate-200/70 bg-white p-6 shadow-sm">
            <h2 className="text-lg font-bold text-ink">Personal details</h2>
            <p className="mt-1 text-sm text-slate-500">Keep your contact details up to date for smooth deliveries.</p>
            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <Input label="Full name" value={name} onChange={(event) => setName(event.target.value)} required minLength={2} />
              <Input label="Phone" value={phone} onChange={(event) => setPhone(event.target.value)} placeholder="10-digit mobile" />
              <div className="sm:col-span-2">
                <Input label="Email" value={me.email} disabled hint="Email is used for sign-in and can't be changed here." />
              </div>
            </div>
            <Button type="submit" className="mt-5" loading={saving}>Save changes</Button>
          </form>

          <div className="space-y-3">
            <div className="rounded-3xl border border-slate-200/70 bg-white p-5 shadow-sm">
              <h2 className="text-sm font-bold text-ink">Quick links</h2>
              <div className="mt-3 space-y-2 text-sm">
                <Link href="/orders" className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2.5 font-medium text-slate-700 hover:bg-brand-50 hover:text-brand-700">
                  My orders <span className="text-slate-400">→</span>
                </Link>
                <Link href="/cart" className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2.5 font-medium text-slate-700 hover:bg-brand-50 hover:text-brand-700">
                  Current basket <span className="text-slate-400">→</span>
                </Link>
                <Link href="/offers" className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2.5 font-medium text-slate-700 hover:bg-brand-50 hover:text-brand-700">
                  Today&apos;s offers <span className="text-slate-400">→</span>
                </Link>
              </div>
            </div>
            <div className="rounded-3xl border border-brand-100 bg-brand-50/60 p-5">
              <Badge tone="brand">Member since {formatDate(me.created_at)}</Badge>
              <p className="mt-2 text-xs leading-relaxed text-brand-900/70">
                You&apos;re part of Hyderabad&apos;s freshest grocery community. Thanks for shopping local.
              </p>
            </div>
          </div>
        </div>
      ) : null}

      {tab === "addresses" ? (
        <div className="mt-5">
          <div className="flex items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold text-ink">Saved addresses</h2>
              <p className="text-sm text-slate-500">Up to 10 addresses for home, work and family.</p>
            </div>
            <Button onClick={openNewAddress} size="sm">
              <Plus className="h-4 w-4" /> Add address
            </Button>
          </div>

          {me.addresses.length === 0 ? (
            <div className="mt-4">
              <EmptyState
                icon={<MapPin className="h-9 w-9" />}
                title="No saved addresses"
                description="Add an address to make checkout faster."
                action={<Button onClick={openNewAddress}>Add your first address</Button>}
              />
            </div>
          ) : (
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {me.addresses.map((address) => (
                <div key={address.id} className="rounded-3xl border border-slate-200/70 bg-white p-5 shadow-sm">
                  <div className="flex items-center justify-between gap-2">
                    <Badge tone={address.is_default ? "brand" : "slate"}>
                      {address.label} {address.is_default ? "· Default" : ""}
                    </Badge>
                    <div className="flex gap-1">
                      <button
                        type="button"
                        aria-label="Edit address"
                        onClick={() => openEditAddress(address)}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        aria-label="Delete address"
                        onClick={() => setDeleteTarget(address)}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-rose-50 hover:text-rose-500"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                  <p className="mt-3 text-sm font-bold text-ink">{address.recipient_name}</p>
                  <p className="mt-1 text-xs leading-relaxed text-slate-500">
                    {[address.line1, address.line2, address.landmark].filter(Boolean).join(", ")}
                    <br />
                    {address.city}, {address.state} — {address.pincode}
                  </p>
                  <p className="mt-1 text-xs font-medium text-slate-600">{address.phone}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : null}

      {tab === "notifications" ? (
        <div className="mt-5 rounded-3xl border border-slate-200/70 bg-white p-5 shadow-sm sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold text-ink">Notifications</h2>
              <p className="text-sm text-slate-500">{unread} unread update{unread === 1 ? "" : "s"}</p>
            </div>
            <Button variant="secondary" size="sm" onClick={() => void markAllRead()} disabled={unread === 0}>
              <Check className="h-3.5 w-3.5" /> Mark all read
            </Button>
          </div>

          <div className="mt-4 space-y-2">
            {notifications.length === 0 ? (
              <EmptyState icon={<Bell className="h-9 w-9" />} title="No notifications yet" description="Order updates and offers will appear here." />
            ) : (
              notifications.map((notification) => (
                <button
                  key={notification.id}
                  type="button"
                  onClick={() => void markRead(notification)}
                  className={cn(
                    "flex w-full items-start gap-3 rounded-2xl border p-4 text-left transition",
                    notification.is_read
                      ? "border-slate-100 bg-white"
                      : "border-brand-200 bg-brand-50/50 hover:bg-brand-50",
                  )}
                >
                  <span className={cn("mt-1 h-2 w-2 shrink-0 rounded-full", notification.is_read ? "bg-slate-200" : "bg-brand-500")} />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <p className="text-sm font-bold text-ink">{notification.title}</p>
                      <span className="text-[10px] text-slate-400">{timeAgo(notification.created_at)}</span>
                    </div>
                    <p className="mt-0.5 text-xs leading-relaxed text-slate-500">{notification.message}</p>
                    {notification.order_id ? (
                      <Link
                        href={`/orders/${notification.order_id}`}
                        className="mt-1.5 inline-block text-[11px] font-semibold text-brand-700 hover:underline"
                      >
                        View order →
                      </Link>
                    ) : null}
                  </div>
                </button>
              ))
            )}
          </div>
        </div>
      ) : null}

      <Modal
        open={addressOpen}
        onClose={() => setAddressOpen(false)}
        title={editing ? "Edit address" : "Add a delivery address"}
        description="We deliver across Hyderabad. Double-check your pincode and flat number."
        size="lg"
      >
        <form onSubmit={saveAddress} className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <Input label="Label" value={form.label} onChange={(event) => setForm({ ...form, label: event.target.value })} required />
            <Input label="Recipient name" value={form.recipient_name} onChange={(event) => setForm({ ...form, recipient_name: event.target.value })} required />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Input label="Phone" value={form.phone} onChange={(event) => setForm({ ...form, phone: event.target.value })} required />
            <Input label="Pincode" value={form.pincode} onChange={(event) => setForm({ ...form, pincode: event.target.value })} maxLength={6} required />
          </div>
          <Input label="Flat / house / building" value={form.line1} onChange={(event) => setForm({ ...form, line1: event.target.value })} required />
          <div className="grid gap-3 sm:grid-cols-2">
            <Input label="Area / street" value={form.line2} onChange={(event) => setForm({ ...form, line2: event.target.value })} />
            <Input label="Landmark" value={form.landmark} onChange={(event) => setForm({ ...form, landmark: event.target.value })} />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Input label="City" value={form.city} onChange={(event) => setForm({ ...form, city: event.target.value })} required />
            <Input label="State" value={form.state} onChange={(event) => setForm({ ...form, state: event.target.value })} required />
          </div>
          <label className="flex items-center gap-2 text-sm text-slate-600">
            <input
              type="checkbox"
              checked={form.is_default}
              onChange={(event) => setForm({ ...form, is_default: event.target.checked })}
              className="h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
            />
            Make this my default address
          </label>
          {formError ? <p className="rounded-xl bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">{formError}</p> : null}
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setAddressOpen(false)}>Cancel</Button>
            <Button type="submit" loading={savingAddress}>{editing ? "Save changes" : "Save address"}</Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Remove this address?"
        size="sm"
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setDeleteTarget(null)}>Keep it</Button>
            <Button variant="danger" loading={deleting} onClick={() => void deleteAddress()}>Remove</Button>
          </div>
        }
      >
        <p className="text-sm text-slate-600">
          {deleteTarget?.line1}, {deleteTarget?.pincode} will be removed from your saved addresses.
        </p>
      </Modal>
    </div>
  );
}
