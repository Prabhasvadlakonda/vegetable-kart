"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { AnimatePresence, motion } from "framer-motion";
import { CheckCircle2, Info, X, XCircle } from "lucide-react";

import { api } from "@/lib/api";
import {
  DEFAULT_PINCODE,
  GUEST_CART_KEY,
  PINCODE_KEY,
} from "@/lib/constants";
import { formatINR } from "@/lib/format";
import type {
  AuthResponse,
  Cart,
  Me,
  Product,
  Serviceability,
  User,
} from "@/lib/types";

/* ------------------------------------------------------------------ */
/* Toasts                                                              */
/* ------------------------------------------------------------------ */

type Tone = "success" | "error" | "info";
type Toast = { id: number; message: string; tone: Tone };

const ToastContext = createContext<{
  toast: (message: string, tone?: Tone) => void;
} | null>(null);

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error("useToast must be used inside Providers");
  return ctx;
}

function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);

  const toast = useCallback((message: string, tone: Tone = "success") => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev.slice(-3), { id, message, tone }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 4200);
  }, []);

  return (
    <ToastContext.Provider value={{ toast }}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 bottom-4 z-[100] flex flex-col items-center gap-2 px-4 sm:bottom-6 sm:right-6 sm:left-auto sm:items-end">
        <AnimatePresence initial={false}>
          {toasts.map((item) => (
            <motion.div
              key={item.id}
              initial={{ opacity: 0, y: 16, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 8, scale: 0.96 }}
              className="pointer-events-auto flex w-full max-w-sm items-start gap-3 rounded-2xl border border-white/60 bg-white/95 px-4 py-3 text-sm shadow-soft backdrop-blur"
            >
              {item.tone === "success" ? (
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-brand-600" />
              ) : item.tone === "error" ? (
                <XCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-500" />
              ) : (
                <Info className="mt-0.5 h-5 w-5 shrink-0 text-sky-500" />
              )}
              <p className="flex-1 leading-snug text-ink">{item.message}</p>
              <button
                type="button"
                aria-label="Dismiss"
                onClick={() =>
                  setToasts((prev) => prev.filter((entry) => entry.id !== item.id))
                }
                className="rounded-full p-1 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </ToastContext.Provider>
  );
}

/* ------------------------------------------------------------------ */
/* Auth                                                                */
/* ------------------------------------------------------------------ */

type AuthContextValue = {
  user: Me | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<Me>;
  register: (payload: {
    name: string;
    email: string;
    phone?: string;
    password: string;
  }) => Promise<Me>;
  logout: () => Promise<void>;
  refresh: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside Providers");
  return ctx;
}

function toMe(user: User): Me {
  return { ...user, addresses: [], delivery_profile: null };
}

function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<Me | null>(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    try {
      const me = await api<Me>("/auth/me");
      setUser(me);
    } catch {
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const login = useCallback(
    async (email: string, password: string) => {
      const response = await api<AuthResponse>("/auth/login", {
        method: "POST",
        body: { email, password },
      });
      const me = toMe(response.user);
      setUser(me);
      void refresh();
      return me;
    },
    [refresh],
  );

  const register = useCallback(
    async (payload: {
      name: string;
      email: string;
      phone?: string;
      password: string;
    }) => {
      const response = await api<AuthResponse>("/auth/register", {
        method: "POST",
        body: payload,
      });
      const me = toMe(response.user);
      setUser(me);
      void refresh();
      return me;
    },
    [refresh],
  );

  const logout = useCallback(async () => {
    await api("/auth/logout", { method: "POST" }).catch(() => undefined);
    setUser(null);
  }, []);

  return (
    <AuthContext.Provider value={{ user, loading, login, register, logout, refresh }}>
      {children}
    </AuthContext.Provider>
  );
}

/* ------------------------------------------------------------------ */
/* Cart                                                                */
/* ------------------------------------------------------------------ */

export type DisplayItem = {
  id: string;
  product: Product;
  quantity: number;
  lineTotalPaise: number;
};

export type DisplayCart = {
  items: DisplayItem[];
  itemCount: number;
  subtotalPaise: number;
  mrpTotalPaise: number;
  savingsPaise: number;
  deliveryFeePaise: number;
  packagingFeePaise: number;
  gstPaise: number;
  totalPaise: number;
  freeDeliveryThresholdPaise: number;
  freeDeliveryRemainingPaise: number;
  isServer: boolean;
};

type CartContextValue = {
  cart: DisplayCart;
  loading: boolean;
  cartOpen: boolean;
  openCart: () => void;
  closeCart: () => void;
  addToCart: (product: Product, quantity?: number) => Promise<void>;
  updateQuantity: (itemId: string, quantity: number) => Promise<void>;
  removeItem: (itemId: string) => Promise<void>;
  clearCart: () => Promise<void>;
  refreshCart: () => Promise<void>;
};

const EMPTY_CART: DisplayCart = {
  items: [],
  itemCount: 0,
  subtotalPaise: 0,
  mrpTotalPaise: 0,
  savingsPaise: 0,
  deliveryFeePaise: 0,
  packagingFeePaise: 0,
  gstPaise: 0,
  totalPaise: 0,
  freeDeliveryThresholdPaise: 19900,
  freeDeliveryRemainingPaise: 19900,
  isServer: false,
};

const CartContext = createContext<CartContextValue | null>(null);

export function useCart() {
  const ctx = useContext(CartContext);
  if (!ctx) throw new Error("useCart must be used inside Providers");
  return ctx;
}

function guestCartTotals(items: DisplayItem[]): DisplayCart {
  const subtotal = items.reduce((sum, item) => sum + item.lineTotalPaise, 0);
  const mrpTotal = items.reduce(
    (sum, item) => sum + item.product.mrp_paise * item.quantity,
    0,
  );
  const gst = items.reduce((sum, item) => {
    const base = item.lineTotalPaise;
    const rate = item.product.tax_rate_bps ?? 0;
    return rate > 0 ? sum + Math.round((base * rate) / (10000 + rate)) : sum;
  }, 0);
  const delivery = items.length === 0 ? 0 : subtotal >= 19900 ? 0 : 1900;
  const packaging = items.length === 0 ? 0 : 500;
  return {
    items,
    itemCount: items.reduce((sum, item) => sum + item.quantity, 0),
    subtotalPaise: subtotal,
    mrpTotalPaise: mrpTotal,
    savingsPaise: Math.max(0, mrpTotal - subtotal),
    deliveryFeePaise: delivery,
    packagingFeePaise: packaging,
    gstPaise: gst,
    totalPaise: subtotal + delivery + packaging,
    freeDeliveryThresholdPaise: 19900,
    freeDeliveryRemainingPaise: Math.max(0, 19900 - subtotal),
    isServer: false,
  };
}

function serverCartToDisplay(cart: Cart): DisplayCart {
  return {
    items: cart.items.map((item) => ({
      id: item.id,
      product: item.product,
      quantity: item.quantity,
      lineTotalPaise: item.line_total_paise,
    })),
    itemCount: cart.item_count,
    subtotalPaise: cart.subtotal_paise,
    mrpTotalPaise: cart.mrp_total_paise,
    savingsPaise: cart.savings_paise,
    deliveryFeePaise: cart.delivery_fee_paise,
    packagingFeePaise: cart.packaging_fee_paise,
    gstPaise: cart.gst_paise,
    totalPaise: cart.total_paise,
    freeDeliveryThresholdPaise: cart.free_delivery_threshold_paise,
    freeDeliveryRemainingPaise: cart.free_delivery_remaining_paise,
    isServer: true,
  };
}

function CartProvider({ children }: { children: ReactNode }) {
  const { user, loading: authLoading } = useAuth();
  const { toast } = useToast();
  const [serverCart, setServerCart] = useState<Cart | null>(null);
  const [guestItems, setGuestItems] = useState<DisplayItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [cartOpen, setCartOpen] = useState(false);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(GUEST_CART_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as DisplayItem[];
        if (Array.isArray(parsed)) setGuestItems(parsed);
      }
    } catch {
      /* ignore malformed storage */
    }
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    try {
      window.localStorage.setItem(GUEST_CART_KEY, JSON.stringify(guestItems));
    } catch {
      /* storage may be full or disabled */
    }
  }, [guestItems, hydrated]);

  const isCustomer = user?.role === "customer";

  const refreshCart = useCallback(async () => {
    if (!isCustomer) {
      setServerCart(null);
      return;
    }
    setLoading(true);
    try {
      const cart = await api<Cart>("/cart");
      setServerCart(cart);
    } catch {
      setServerCart(null);
    } finally {
      setLoading(false);
    }
  }, [isCustomer]);

  useEffect(() => {
    if (authLoading) return;
    let cancelled = false;

    async function sync() {
      if (!isCustomer) {
        setServerCart(null);
        return;
      }
      // Merge any guest cart into the signed-in cart exactly once.
      if (guestItems.length > 0) {
        try {
          await api<Cart>("/cart/merge", {
            method: "POST",
            body: {
              items: guestItems.map((item) => ({
                product_id: item.product.id,
                quantity: item.quantity,
              })),
            },
          });
          if (!cancelled) setGuestItems([]);
        } catch {
          /* merge failures should not block the session */
        }
      }
      try {
        const cart = await api<Cart>("/cart");
        if (!cancelled) setServerCart(cart);
      } catch {
        if (!cancelled) setServerCart(null);
      }
    }

    void sync();
    return () => {
      cancelled = true;
    };
    // guestItems intentionally excluded: merge happens on sign-in, not on every mutation.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isCustomer, authLoading]);

  const cart = useMemo<DisplayCart>(() => {
    if (isCustomer) {
      return serverCart ? serverCartToDisplay(serverCart) : EMPTY_CART;
    }
    return guestCartTotals(guestItems);
  }, [isCustomer, serverCart, guestItems]);

  const addToCart = useCallback(
    async (product: Product, quantity = 1) => {
      if (isCustomer) {
        try {
          const updated = await api<Cart>("/cart/items", {
            method: "POST",
            body: { product_id: product.id, quantity },
          });
          setServerCart(updated);
          toast(`${product.name} added to cart`);
          setCartOpen(true);
        } catch (error) {
          toast(error instanceof Error ? error.message : "Could not add item", "error");
        }
        return;
      }
      if (user) {
        toast("Sign in with a customer account to shop", "error");
        return;
      }
      setGuestItems((prev) => {
        const existing = prev.find((item) => item.product.id === product.id);
        if (existing) {
          const nextQty = Math.min(20, existing.quantity + quantity);
          return prev.map((item) =>
            item.product.id === product.id
              ? { ...item, quantity: nextQty, lineTotalPaise: nextQty * product.price_paise }
              : item,
          );
        }
        return [
          ...prev,
          {
            id: product.id,
            product,
            quantity,
            lineTotalPaise: product.price_paise * quantity,
          },
        ];
      });
      toast(`${product.name} added to cart`);
      setCartOpen(true);
    },
    [isCustomer, user, toast],
  );

  const updateQuantity = useCallback(
    async (itemId: string, quantity: number) => {
      if (isCustomer) {
        try {
          if (quantity <= 0) {
            const updated = await api<Cart>(`/cart/items/${itemId}`, { method: "DELETE" });
            setServerCart(updated);
          } else {
            const updated = await api<Cart>(`/cart/items/${itemId}`, {
              method: "PATCH",
              body: { quantity },
            });
            setServerCart(updated);
          }
        } catch (error) {
          toast(error instanceof Error ? error.message : "Could not update cart", "error");
        }
        return;
      }
      setGuestItems((prev) =>
        quantity <= 0
          ? prev.filter((item) => item.id !== itemId)
          : prev.map((item) =>
              item.id === itemId
                ? {
                    ...item,
                    quantity,
                    lineTotalPaise: item.product.price_paise * quantity,
                  }
                : item,
            ),
      );
    },
    [isCustomer, toast],
  );

  const removeItem = useCallback(
    async (itemId: string) => {
      await updateQuantity(itemId, 0);
    },
    [updateQuantity],
  );

  const clearCart = useCallback(async () => {
    if (isCustomer) {
      try {
        const updated = await api<Cart>("/cart", { method: "DELETE" });
        setServerCart(updated);
      } catch (error) {
        toast(error instanceof Error ? error.message : "Could not clear cart", "error");
      }
      return;
    }
    setGuestItems([]);
  }, [isCustomer, toast]);

  return (
    <CartContext.Provider
      value={{
        cart,
        loading,
        cartOpen,
        openCart: () => setCartOpen(true),
        closeCart: () => setCartOpen(false),
        addToCart,
        updateQuantity,
        removeItem,
        clearCart,
        refreshCart,
      }}
    >
      {children}
    </CartContext.Provider>
  );
}

/* ------------------------------------------------------------------ */
/* Location / serviceability                                           */
/* ------------------------------------------------------------------ */

type LocationContextValue = {
  pincode: string;
  serviceability: Serviceability | null;
  checking: boolean;
  setPincode: (pincode: string) => Promise<Serviceability | null>;
};

const LocationContext = createContext<LocationContextValue | null>(null);

export function useLocation() {
  const ctx = useContext(LocationContext);
  if (!ctx) throw new Error("useLocation must be used inside Providers");
  return ctx;
}

function LocationProvider({ children }: { children: ReactNode }) {
  const [pincode, setPincodeState] = useState(DEFAULT_PINCODE);
  const [serviceability, setServiceability] = useState<Serviceability | null>(null);
  const [checking, setChecking] = useState(false);

  const check = useCallback(async (value: string) => {
    setChecking(true);
    try {
      const result = await api<Serviceability>(`/serviceability?pincode=${value}`);
      setServiceability(result);
      return result;
    } catch {
      setServiceability(null);
      return null;
    } finally {
      setChecking(false);
    }
  }, []);

  useEffect(() => {
    let stored = DEFAULT_PINCODE;
    try {
      stored = window.localStorage.getItem(PINCODE_KEY) ?? DEFAULT_PINCODE;
    } catch {
      /* ignore */
    }
    setPincodeState(stored);
    void check(stored);
  }, [check]);

  const setPincode = useCallback(
    async (value: string) => {
      const clean = value.replace(/\D/g, "").slice(0, 6);
      setPincodeState(clean);
      try {
        window.localStorage.setItem(PINCODE_KEY, clean);
      } catch {
        /* ignore */
      }
      if (clean.length !== 6) {
        setServiceability(null);
        return null;
      }
      return check(clean);
    },
    [check],
  );

  return (
    <LocationContext.Provider value={{ pincode, serviceability, checking, setPincode }}>
      {children}
    </LocationContext.Provider>
  );
}

/* ------------------------------------------------------------------ */
/* Root                                                                */
/* ------------------------------------------------------------------ */

export function Providers({ children }: { children: ReactNode }) {
  return (
    <ToastProvider>
      <AuthProvider>
        <LocationProvider>
          <CartProvider>{children}</CartProvider>
        </LocationProvider>
      </AuthProvider>
    </ToastProvider>
  );
}

export function Price({ paise }: { paise: number }) {
  return <span>{formatINR(paise)}</span>;
}
