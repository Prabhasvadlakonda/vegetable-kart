"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  Banknote,
  Check,
  CreditCard,
  Info,
  MapPin,
  Plus,
  ShieldCheck,
  ShoppingBag,
  Tag,
  Truck,
} from "lucide-react";

import { useAuth, useCart, useToast } from "@/components/providers";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { EmptyState, PageLoader } from "@/components/ui/states";
import { api } from "@/lib/api";
import { cn, formatINR } from "@/lib/format";
import type {
  Address,
  CheckoutPreview,
  CouponValidation,
  Order,
  PaymentConfig,
  PaymentCreate,
} from "@/lib/types";

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => { open: () => void };
  }
}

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

export default function CheckoutPage() {
  const router = useRouter();
  const { user, loading: authLoading } = useAuth();
  const { cart, refreshCart } = useCart();
  const { toast } = useToast();

  const [addresses, setAddresses] = useState<Address[]>([]);
  const [selectedAddress, setSelectedAddress] = useState<string>("");
  const [paymentMethod, setPaymentMethod] = useState<"COD" | "RAZORPAY">("COD");
  const [paymentConfig, setPaymentConfig] = useState<PaymentConfig | null>(null);
  const [couponCode, setCouponCode] = useState("");
  const [coupon, setCoupon] = useState<CouponValidation | null>(null);
  const [instructions, setInstructions] = useState("");
  const [preview, setPreview] = useState<CheckoutPreview | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [placing, setPlacing] = useState(false);
  const [addressOpen, setAddressOpen] = useState(false);
  const [form, setForm] = useState({ ...emptyAddress });
  const [savingAddress, setSavingAddress] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [mockPayment, setMockPayment] = useState<PaymentCreate | null>(null);
  const [mockOrderId, setMockOrderId] = useState<string>("");
  const [paying, setPaying] = useState(false);

  const isCustomer = user?.role === "customer";

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      router.replace("/login?next=/checkout");
      return;
    }
    if (user.role !== "customer") {
      router.replace("/");
    }
  }, [authLoading, user, router]);

  useEffect(() => {
    if (!isCustomer) return;
    let cancelled = false;
    Promise.all([
      api<Address[]>("/auth/addresses"),
      api<PaymentConfig>("/payments/config").catch(() => null),
    ])
      .then(([addressData, config]) => {
        if (cancelled) return;
        setAddresses(addressData);
        const preferred = addressData.find((item) => item.is_default) ?? addressData[0];
        if (preferred) setSelectedAddress(preferred.id);
        else setAddressOpen(true);
        setPaymentConfig(config);
      })
      .catch(() => {
        if (!cancelled) toast("Could not load your addresses", "error");
      });
    return () => {
      cancelled = true;
    };
  }, [isCustomer, toast]);

  const fetchPreview = useCallback(
    async (addressId: string, method: "COD" | "RAZORPAY", appliedCoupon: string | null) => {
      if (!addressId) return;
      setPreviewLoading(true);
      try {
        const result = await api<CheckoutPreview>("/checkout/preview", {
          method: "POST",
          body: {
            address_id: addressId,
            payment_method: method,
            coupon_code: appliedCoupon,
          },
        });
        setPreview(result);
      } catch (error) {
        toast(error instanceof Error ? error.message : "Could not calculate totals", "error");
      } finally {
        setPreviewLoading(false);
      }
    },
    [toast],
  );

  useEffect(() => {
    if (!selectedAddress) return;
    void fetchPreview(selectedAddress, paymentMethod, coupon?.valid ? coupon.code : null);
  }, [selectedAddress, paymentMethod, coupon, fetchPreview]);

  async function applyCoupon() {
    const value = couponCode.trim();
    if (!value) return;
    try {
      const result = await api<CouponValidation>("/coupons/validate", {
        method: "POST",
        body: { code: value },
      });
      setCoupon(result);
      toast(result.message, result.valid ? "success" : "error");
    } catch (error) {
      toast(error instanceof Error ? error.message : "Could not validate coupon", "error");
    }
  }

  async function saveAddress(event: React.FormEvent) {
    event.preventDefault();
    setFormError(null);
    setSavingAddress(true);
    try {
      const created = await api<Address>("/auth/addresses", {
        method: "POST",
        body: {
          ...form,
          line2: form.line2 || null,
          landmark: form.landmark || null,
          phone: form.phone.replace(/\D/g, "").slice(0, 10) || form.phone,
          pincode: form.pincode.replace(/\D/g, "").slice(0, 6),
        },
      });
      const refreshed = await api<Address[]>("/auth/addresses");
      setAddresses(refreshed);
      setSelectedAddress(created.id);
      setAddressOpen(false);
      setForm({ ...emptyAddress });
      toast("Address saved");
    } catch (error) {
      const message = error instanceof Error ? error.message : "Could not save address";
      setFormError(message);
    } finally {
      setSavingAddress(false);
    }
  }

  async function placeOrder() {
    if (!selectedAddress) {
      toast("Add a delivery address first", "error");
      return;
    }
    if (preview && !preview.serviceable) {
      toast("This address is not serviceable yet", "error");
      return;
    }
    setPlacing(true);
    try {
      const order = await api<Order>("/orders", {
        method: "POST",
        body: {
          address_id: selectedAddress,
          payment_method: paymentMethod,
          coupon_code: coupon?.valid ? coupon.code : null,
          delivery_instructions: instructions || null,
        },
      });
      await refreshCart();

      if (paymentMethod === "COD") {
        toast("Order confirmed. Pay on delivery.");
        router.push(`/orders/${order.id}?placed=1`);
        return;
      }

      const payment = await api<PaymentCreate>(`/payments/${order.id}/create`, { method: "POST" });
      if (payment.mock) {
        setMockPayment(payment);
        setMockOrderId(order.id);
        return;
      }
      await openRazorpay(payment, order.id);
    } catch (error) {
      toast(error instanceof Error ? error.message : "Could not place order", "error");
    } finally {
      setPlacing(false);
    }
  }

  async function openRazorpay(payment: PaymentCreate, orderId: string) {
    const loaded = await loadScript("https://checkout.razorpay.com/v1/checkout.js");
    if (!loaded || !window.Razorpay) {
      toast("Could not load the payment window. Try again.", "error");
      return;
    }
    const instance = new window.Razorpay({
      key: payment.key_id,
      amount: payment.amount_paise,
      currency: payment.currency,
      name: "Vegetable Kart",
      description: `Order ${payment.order_number}`,
      order_id: payment.provider_order_id,
      prefill: {
        name: payment.prefill_name,
        email: payment.prefill_email,
        contact: payment.prefill_phone,
      },
      theme: { color: "#16a34a" },
      handler: async (response: Record<string, string>) => {
        try {
          await api("/payments/verify", {
            method: "POST",
            body: {
              razorpay_order_id: response.razorpay_order_id,
              razorpay_payment_id: response.razorpay_payment_id,
              razorpay_signature: response.razorpay_signature,
            },
          });
          toast("Payment successful");
          router.push(`/orders/${orderId}?placed=1`);
        } catch {
          toast("Payment verification failed. Contact support.", "error");
          router.push(`/orders/${orderId}`);
        }
      },
      modal: {
        ondismiss: () => toast("Payment cancelled. Your order is awaiting payment.", "info"),
      },
    });
    instance.open();
  }

  async function confirmMockPayment() {
    if (!mockPayment) return;
    setPaying(true);
    try {
      await api(`/payments/mock/${mockPayment.payment_id}/success`, { method: "POST" });
      toast("Test payment successful");
      router.push(`/orders/${mockOrderId}?placed=1`);
    } catch (error) {
      toast(error instanceof Error ? error.message : "Mock payment failed", "error");
    } finally {
      setPaying(false);
    }
  }

  if (authLoading || !isCustomer) return <PageLoader label="Preparing checkout…" />;

  if (cart.items.length === 0) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-14 sm:px-6">
        <EmptyState
          icon={<ShoppingBag className="h-10 w-10" />}
          title="Your basket is empty"
          description="Add a few fresh items before heading to checkout."
          action={
            <Link href="/category/all">
              <Button>Shop fresh produce</Button>
            </Link>
          }
        />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6">
      <Link href="/cart" className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-brand-700">
        <ArrowLeft className="h-3.5 w-3.5" /> Back to basket
      </Link>
      <h1 className="mt-2 text-3xl font-extrabold tracking-tight text-ink">Checkout</h1>
      <p className="mt-1 text-sm text-slate-500">
        Confirm your address, choose how to pay, and we&apos;ll get it packed.
      </p>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1.45fr_0.85fr]">
        <div className="space-y-4">
          {/* Address */}
          <section className="rounded-3xl border border-slate-200/70 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between gap-3">
              <h2 className="flex items-center gap-2 text-base font-bold text-ink">
                <span className="grid h-7 w-7 place-items-center rounded-full bg-brand-600 text-xs font-bold text-white">1</span>
                Delivery address
              </h2>
              <button
                type="button"
                onClick={() => setAddressOpen(true)}
                className="inline-flex items-center gap-1 text-xs font-semibold text-brand-700 hover:underline"
              >
                <Plus className="h-3.5 w-3.5" /> Add new
              </button>
            </div>

            {addresses.length === 0 ? (
              <button
                type="button"
                onClick={() => setAddressOpen(true)}
                className="mt-4 flex w-full items-center justify-center gap-2 rounded-2xl border border-dashed border-brand-300 bg-brand-50/50 px-4 py-8 text-sm font-semibold text-brand-700"
              >
                <MapPin className="h-4 w-4" /> Add your first delivery address
              </button>
            ) : (
              <div className="mt-4 grid gap-2.5 sm:grid-cols-2">
                {addresses.map((address) => {
                  const active = selectedAddress === address.id;
                  return (
                    <button
                      key={address.id}
                      type="button"
                      onClick={() => setSelectedAddress(address.id)}
                      className={cn(
                        "relative rounded-2xl border p-4 text-left transition",
                        active
                          ? "border-brand-500 bg-brand-50/60 ring-2 ring-brand-500/20"
                          : "border-slate-200 hover:border-brand-300",
                      )}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <Badge tone={active ? "brand" : "slate"}>{address.label}</Badge>
                        {active ? <Check className="h-4 w-4 text-brand-600" /> : null}
                      </div>
                      <p className="mt-2 text-sm font-bold text-ink">{address.recipient_name}</p>
                      <p className="mt-0.5 text-xs leading-relaxed text-slate-500">
                        {[address.line1, address.line2, address.landmark].filter(Boolean).join(", ")}
                        <br />
                        {address.city}, {address.state} — {address.pincode}
                      </p>
                      <p className="mt-1 text-xs font-medium text-slate-600">{address.phone}</p>
                    </button>
                  );
                })}
              </div>
            )}
          </section>

          {/* Payment */}
          <section className="rounded-3xl border border-slate-200/70 bg-white p-5 shadow-sm">
            <h2 className="flex items-center gap-2 text-base font-bold text-ink">
              <span className="grid h-7 w-7 place-items-center rounded-full bg-brand-600 text-xs font-bold text-white">2</span>
              Payment method
            </h2>
            <div className="mt-4 grid gap-2.5 sm:grid-cols-2">
              <button
                type="button"
                onClick={() => setPaymentMethod("COD")}
                className={cn(
                  "flex items-start gap-3 rounded-2xl border p-4 text-left transition",
                  paymentMethod === "COD" ? "border-brand-500 bg-brand-50/60 ring-2 ring-brand-500/20" : "border-slate-200 hover:border-brand-300",
                )}
              >
                <span className="grid h-9 w-9 place-items-center rounded-xl bg-brand-100 text-brand-700">
                  <Banknote className="h-4 w-4" />
                </span>
                <span>
                  <span className="block text-sm font-bold text-ink">Cash on delivery</span>
                  <span className="mt-0.5 block text-xs text-slate-500">Pay the rider in cash or UPI at the door.</span>
                </span>
              </button>

              <button
                type="button"
                onClick={() => setPaymentMethod("RAZORPAY")}
                className={cn(
                  "flex items-start gap-3 rounded-2xl border p-4 text-left transition",
                  paymentMethod === "RAZORPAY" ? "border-brand-500 bg-brand-50/60 ring-2 ring-brand-500/20" : "border-slate-200 hover:border-brand-300",
                )}
              >
                <span className="grid h-9 w-9 place-items-center rounded-xl bg-sky-100 text-sky-700">
                  <CreditCard className="h-4 w-4" />
                </span>
                <span>
                  <span className="flex items-center gap-1.5 text-sm font-bold text-ink">
                    Pay online
                    {paymentConfig && !paymentConfig.enabled ? <Badge tone="amber">Test mode</Badge> : null}
                  </span>
                  <span className="mt-0.5 block text-xs text-slate-500">
                    Razorpay — UPI, cards, netbanking & wallets.
                  </span>
                </span>
              </button>
            </div>

            {paymentMethod === "RAZORPAY" && paymentConfig ? (
              <div className="mt-3 flex items-start gap-2 rounded-2xl bg-amber-50 p-3 text-xs text-amber-800">
                <Info className="mt-0.5 h-4 w-4 shrink-0" />
                <p>
                  {paymentConfig.enabled
                    ? "Razorpay is live. You'll be redirected to a secure payment window."
                    : "Razorpay keys aren't configured on this deployment, so a clearly-labelled mock payment will be used for the demo."}
                </p>
              </div>
            ) : null}
          </section>

          {/* Coupon + instructions */}
          <section className="rounded-3xl border border-slate-200/70 bg-white p-5 shadow-sm">
            <h2 className="flex items-center gap-2 text-base font-bold text-ink">
              <span className="grid h-7 w-7 place-items-center rounded-full bg-brand-600 text-xs font-bold text-white">3</span>
              Offers & instructions
            </h2>

            <div className="mt-4 flex gap-2">
              <div className="relative flex-1">
                <Tag className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  value={couponCode}
                  onChange={(event) => setCouponCode(event.target.value.toUpperCase())}
                  placeholder="Coupon code"
                  className="h-11 w-full rounded-2xl border border-slate-200 pl-10 pr-4 text-sm uppercase outline-none focus:border-brand-400 focus:ring-4 focus:ring-brand-500/10"
                />
              </div>
              <Button type="button" variant="secondary" onClick={() => void applyCoupon()}>
                Apply
              </Button>
            </div>
            {coupon ? (
              <p className={cn("mt-2 text-xs font-medium", coupon.valid ? "text-brand-700" : "text-rose-600")}>
                {coupon.message}
                {coupon.valid ? ` · saving ${formatINR(coupon.discount_paise)}` : ""}
              </p>
            ) : null}

            <div className="mt-4">
              <Textarea
                label="Delivery instructions (optional)"
                value={instructions}
                onChange={(event) => setInstructions(event.target.value)}
                placeholder="e.g. Ring the bell twice, leave at the door, call on arrival…"
                maxLength={400}
              />
            </div>
          </section>

          {preview && !preview.serviceable ? (
            <div className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
              {preview.message} Change your address or pincode to continue.
            </div>
          ) : null}
        </div>

        {/* Summary */}
        <aside className="lg:sticky lg:top-40 lg:self-start">
          <div className="rounded-3xl border border-slate-200/70 bg-white p-5 shadow-card">
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-ink">Order summary</h2>
              {previewLoading ? <span className="text-[10px] font-semibold text-brand-600">Updating…</span> : null}
            </div>

            <div className="mt-3 max-h-56 space-y-2 overflow-y-auto pr-1">
              {(preview?.lines ?? cart.items.map((item) => ({
                product_id: item.product.id,
                name: item.product.name,
                unit: item.product.unit,
                quantity: item.quantity,
                unit_price_paise: item.product.price_paise,
                line_total_paise: item.lineTotalPaise,
                available: true,
              }))).map((line) => (
                <div key={line.product_id} className="flex items-center justify-between gap-2 text-xs">
                  <span className="min-w-0 truncate text-slate-600">
                    {line.name} <span className="text-slate-400">× {line.quantity}</span>
                  </span>
                  <span className="shrink-0 font-semibold text-ink">{formatINR(line.line_total_paise)}</span>
                </div>
              ))}
            </div>

            <div className="mt-4 space-y-2 border-t border-slate-100 pt-4 text-sm">
              <SummaryRow label="Item subtotal" value={formatINR(preview?.subtotal_paise ?? cart.subtotalPaise)} />
              {(preview?.discount_paise ?? 0) > 0 ? (
                <SummaryRow label={`Coupon ${preview?.coupon_code ?? ""}`} value={`− ${formatINR(preview?.discount_paise ?? 0)}`} tone="brand" />
              ) : null}
              <SummaryRow
                label="Delivery"
                value={(preview?.delivery_fee_paise ?? cart.deliveryFeePaise) === 0 ? "Free" : formatINR(preview?.delivery_fee_paise ?? cart.deliveryFeePaise)}
                tone={(preview?.delivery_fee_paise ?? cart.deliveryFeePaise) === 0 ? "brand" : undefined}
              />
              <SummaryRow label="Packaging" value={formatINR(preview?.packaging_fee_paise ?? cart.packagingFeePaise)} />
              <SummaryRow label="GST (included)" value={formatINR(preview?.gst_paise ?? cart.gstPaise)} muted />
              <div className="flex items-center justify-between border-t border-slate-100 pt-3">
                <span className="text-base font-bold text-ink">To pay</span>
                <span className="text-xl font-extrabold text-ink">{formatINR(preview?.total_paise ?? cart.totalPaise)}</span>
              </div>
            </div>

            {preview ? (
              <div className="mt-3 flex items-center gap-2 rounded-xl bg-brand-50 px-3 py-2 text-[11px] font-semibold text-brand-800">
                <Truck className="h-3.5 w-3.5" />
                Arriving in about {preview.eta_minutes ?? 12} minutes
              </div>
            ) : null}

            <Button
              className="mt-4 w-full"
              size="lg"
              loading={placing}
              disabled={!selectedAddress || (preview ? !preview.serviceable : false)}
              onClick={() => void placeOrder()}
            >
              {paymentMethod === "COD" ? "Place order" : "Place order & pay"}
              <ArrowRight className="h-4 w-4" />
            </Button>
            <p className="mt-3 flex items-center justify-center gap-1.5 text-[11px] text-slate-400">
              <ShieldCheck className="h-3.5 w-3.5 text-brand-600" /> Secure checkout · OTP handover
            </p>
          </div>
        </aside>
      </div>

      {/* Address modal */}
      <Modal
        open={addressOpen}
        onClose={() => setAddressOpen(false)}
        title="Add a delivery address"
        description="We deliver across Hyderabad. Double-check your pincode and flat number."
        size="lg"
      >
        <form onSubmit={saveAddress} className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-2">
            <Input label="Label" value={form.label} onChange={(event) => setForm({ ...form, label: event.target.value })} placeholder="Home / Work" required />
            <Input label="Recipient name" value={form.recipient_name} onChange={(event) => setForm({ ...form, recipient_name: event.target.value })} placeholder="Full name" required />
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <Input label="Phone" value={form.phone} onChange={(event) => setForm({ ...form, phone: event.target.value })} placeholder="10-digit mobile" inputMode="tel" required />
            <Input label="Pincode" value={form.pincode} onChange={(event) => setForm({ ...form, pincode: event.target.value })} placeholder="500032" inputMode="numeric" maxLength={6} required />
          </div>
          <Input label="Flat / house / building" value={form.line1} onChange={(event) => setForm({ ...form, line1: event.target.value })} placeholder="Flat 704, Aparna Cyber Life" required />
          <div className="grid gap-3 sm:grid-cols-2">
            <Input label="Area / street" value={form.line2} onChange={(event) => setForm({ ...form, line2: event.target.value })} placeholder="Nallagandla" />
            <Input label="Landmark" value={form.landmark} onChange={(event) => setForm({ ...form, landmark: event.target.value })} placeholder="Near Oakridge School" />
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
            <Button type="button" variant="secondary" onClick={() => setAddressOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={savingAddress}>
              Save address
            </Button>
          </div>
        </form>
      </Modal>

      {/* Mock payment modal */}
      <Modal
        open={Boolean(mockPayment)}
        onClose={() => {
          setMockPayment(null);
          if (mockOrderId) router.push(`/orders/${mockOrderId}`);
        }}
        title="Mock payment (test mode)"
        description="Razorpay keys are not configured. This simulates a successful online payment."
        size="sm"
        footer={
          <div className="flex justify-end gap-2">
            <Button
              variant="secondary"
              onClick={() => {
                const id = mockOrderId;
                setMockPayment(null);
                router.push(`/orders/${id}`);
              }}
            >
              Pay later
            </Button>
            <Button loading={paying} onClick={() => void confirmMockPayment()}>
              <BadgeCheck className="h-4 w-4" /> Pay {mockPayment ? formatINR(mockPayment.amount_paise) : ""}
            </Button>
          </div>
        }
      >
        {mockPayment ? (
          <div className="space-y-3 text-sm text-slate-600">
            <div className="rounded-2xl bg-slate-50 p-4">
              <p className="flex justify-between"><span>Order</span><span className="font-semibold text-ink">{mockPayment.order_number}</span></p>
              <p className="mt-1 flex justify-between"><span>Amount</span><span className="font-semibold text-ink">{formatINR(mockPayment.amount_paise)}</span></p>
              <p className="mt-1 flex justify-between"><span>Method</span><span className="font-semibold text-ink">Razorpay (mock)</span></p>
            </div>
            <p className="text-xs text-slate-500">
              This is a demo payment. In production, Razorpay&apos;s secure checkout would open here
              and the signature would be verified server-side.
            </p>
          </div>
        ) : null}
      </Modal>
    </div>
  );
}

function SummaryRow({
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

function loadScript(src: string): Promise<boolean> {
  return new Promise((resolve) => {
    if (document.querySelector(`script[src="${src}"]`)) {
      resolve(true);
      return;
    }
    const script = document.createElement("script");
    script.src = src;
    script.async = true;
    script.onload = () => resolve(true);
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}
