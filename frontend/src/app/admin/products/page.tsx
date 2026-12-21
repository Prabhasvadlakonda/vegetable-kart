"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ImagePlus,
  Leaf,
  Pencil,
  Plus,
  RefreshCcw,
  Search,
  Sparkles,
  Trash2,
} from "lucide-react";

import { AdminPageHeader } from "@/components/admin-shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input, Select, Textarea } from "@/components/ui/input";
import { Modal } from "@/components/ui/modal";
import { EmptyState, PageLoader } from "@/components/ui/states";
import { api, imageUrl } from "@/lib/api";
import { cn, discountPercent, formatINR } from "@/lib/format";
import type { Category, Product, ProductList, Warehouse } from "@/lib/types";

const IMAGE_OPTIONS = [
  "/products/tomato.jpg",
  "/products/onion.jpg",
  "/products/potato.jpg",
  "/products/spinach.jpg",
  "/products/carrot.jpg",
  "/products/broccoli.jpg",
  "/products/apple.jpg",
  "/products/banana.jpg",
  "/products/strawberry.jpg",
  "/products/milk.jpg",
  "/products/paneer.jpg",
  "/products/rice.jpg",
];

type FormState = {
  name: string;
  category_id: string;
  description: string;
  image_url: string;
  unit: string;
  weight_grams: string;
  freshness_note: string;
  price: string;
  mrp: string;
  shelf_life_days: string;
  tax_rate_bps: string;
  initial_stock: string;
  low_stock_threshold: string;
  is_organic: boolean;
  is_bestseller: boolean;
  is_fresh_arrival: boolean;
  is_active: boolean;
};

const EMPTY_FORM: FormState = {
  name: "",
  category_id: "",
  description: "",
  image_url: "/products/tomato.jpg",
  unit: "500g",
  weight_grams: "500",
  freshness_note: "Farm fresh",
  price: "",
  mrp: "",
  shelf_life_days: "5",
  tax_rate_bps: "0",
  initial_stock: "50",
  low_stock_threshold: "10",
  is_organic: false,
  is_bestseller: false,
  is_fresh_arrival: false,
  is_active: true,
};

export default function AdminProductsPage() {
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [warehouses, setWarehouses] = useState<Warehouse[]>([]);
  const [total, setTotal] = useState(0);
  const [query, setQuery] = useState("");
  const [draft, setDraft] = useState("");
  const [category, setCategory] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Product | null>(null);
  const [form, setForm] = useState<FormState>({ ...EMPTY_FORM });
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Product | null>(null);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ page_size: "100" });
      if (query) params.set("q", query);
      if (category) params.set("category", category);
      const data = await api<ProductList>(`/admin/products?${params.toString()}`);
      setProducts(data.items);
      setTotal(data.total);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load products");
    } finally {
      setLoading(false);
    }
  }, [query, category]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    Promise.all([
      api<Category[]>("/admin/categories").catch(() => []),
      api<Warehouse[]>("/admin/warehouses").catch(() => []),
    ]).then(([categoryData, warehouseData]) => {
      setCategories(categoryData);
      setWarehouses(warehouseData);
    });
  }, []);

  const activeCount = useMemo(() => products.filter((product) => product.is_active).length, [products]);

  function openCreate() {
    setEditing(null);
    setForm({
      ...EMPTY_FORM,
      category_id: categories[0]?.id ?? "",
    });
    setFormError(null);
    setModalOpen(true);
  }

  function openEdit(product: Product) {
    setEditing(product);
    setForm({
      name: product.name,
      category_id: product.category_id,
      description: product.description ?? "",
      image_url: product.image_url,
      unit: product.unit,
      weight_grams: String(product.weight_grams),
      freshness_note: product.freshness_note,
      price: (product.price_paise / 100).toString(),
      mrp: (product.mrp_paise / 100).toString(),
      shelf_life_days: String(product.shelf_life_days),
      tax_rate_bps: String(product.tax_rate_bps),
      initial_stock: "0",
      low_stock_threshold: "10",
      is_organic: product.is_organic,
      is_bestseller: product.is_bestseller,
      is_fresh_arrival: product.is_fresh_arrival,
      is_active: product.is_active,
    });
    setFormError(null);
    setModalOpen(true);
  }

  async function save(event: React.FormEvent) {
    event.preventDefault();
    setFormError(null);
    const price = Math.round(Number(form.price) * 100);
    const mrp = Math.round(Number(form.mrp) * 100);
    if (!form.name.trim() || form.name.trim().length < 2) {
      setFormError("Product name needs at least 2 characters");
      return;
    }
    if (!form.category_id) {
      setFormError("Choose a category");
      return;
    }
    if (!price || price < 1 || !mrp || mrp < 1) {
      setFormError("Enter a valid selling price and MRP");
      return;
    }
    if (mrp < price) {
      setFormError("MRP cannot be lower than the selling price");
      return;
    }

    setSaving(true);
    try {
      if (editing) {
        await api<Product>(`/admin/products/${editing.id}`, {
          method: "PATCH",
          body: {
            name: form.name.trim(),
            category_id: form.category_id,
            description: form.description || null,
            image_url: form.image_url,
            unit: form.unit,
            weight_grams: Number(form.weight_grams) || 500,
            freshness_note: form.freshness_note,
            price_paise: price,
            mrp_paise: mrp,
            shelf_life_days: Number(form.shelf_life_days) || 0,
            tax_rate_bps: Number(form.tax_rate_bps) || 0,
            is_organic: form.is_organic,
            is_bestseller: form.is_bestseller,
            is_fresh_arrival: form.is_fresh_arrival,
            is_active: form.is_active,
          },
        });
      } else {
        await api<Product>("/admin/products", {
          method: "POST",
          body: {
            name: form.name.trim(),
            category_id: form.category_id,
            description: form.description || null,
            image_url: form.image_url,
            unit: form.unit,
            weight_grams: Number(form.weight_grams) || 500,
            freshness_note: form.freshness_note,
            price_paise: price,
            mrp_paise: mrp,
            shelf_life_days: Number(form.shelf_life_days) || 0,
            tax_rate_bps: Number(form.tax_rate_bps) || 0,
            initial_stock: Number(form.initial_stock) || 0,
            low_stock_threshold: Number(form.low_stock_threshold) || 10,
            warehouse_id: warehouses[0]?.id ?? null,
            is_organic: form.is_organic,
            is_bestseller: form.is_bestseller,
            is_fresh_arrival: form.is_fresh_arrival,
            is_active: form.is_active,
          },
        });
      }
      setModalOpen(false);
      await load();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Could not save the product");
    } finally {
      setSaving(false);
    }
  }

  async function deactivate() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await api<Product>(`/admin/products/${deleteTarget.id}`, { method: "DELETE" });
      setDeleteTarget(null);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not deactivate the product");
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div>
      <AdminPageHeader
        title="Catalogue"
        description={`${total} products · ${activeCount} active in this view. Prices are stored in paise, shown in rupees.`}
        action={
          <Button size="sm" onClick={openCreate}>
            <Plus className="h-3.5 w-3.5" /> New product
          </Button>
        }
      />

      <div className="flex flex-col gap-3 rounded-3xl border border-slate-200/70 bg-white p-3 shadow-sm lg:flex-row lg:items-center lg:justify-between">
        <form
          onSubmit={(event) => {
            event.preventDefault();
            setQuery(draft.trim());
          }}
          className="relative w-full lg:w-80"
        >
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            placeholder="Search products by name"
            className="h-10 w-full rounded-full border border-slate-200 bg-slate-50/70 pl-10 pr-4 text-sm outline-none focus:border-brand-400 focus:bg-white"
          />
        </form>

        <div className="flex items-center gap-2">
          <select
            value={category}
            onChange={(event) => setCategory(event.target.value)}
            className="h-10 rounded-full border border-slate-200 bg-white px-3 text-xs font-semibold text-ink outline-none focus:border-brand-400"
          >
            <option value="">All categories</option>
            {categories.map((item) => (
              <option key={item.id} value={item.slug}>
                {item.icon} {item.name}
              </option>
            ))}
          </select>
          <Button variant="secondary" size="sm" loading={loading} onClick={() => void load()}>
            <RefreshCcw className="h-3.5 w-3.5" /> Refresh
          </Button>
        </div>
      </div>

      {error ? (
        <p className="mt-3 rounded-2xl bg-rose-50 px-4 py-3 text-sm font-medium text-rose-700">{error}</p>
      ) : null}

      {loading ? (
        <PageLoader label="Loading the catalogue…" />
      ) : products.length === 0 ? (
        <div className="mt-4">
          <EmptyState
            icon={<Leaf className="h-9 w-9" />}
            title="No products found"
            description="Adjust the search or add a new product to the catalogue."
            action={<Button onClick={openCreate}>Add a product</Button>}
          />
        </div>
      ) : (
        <div className="mt-4 table-shell">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px]">
              <thead className="border-b border-slate-100 bg-slate-50/70">
                <tr>
                  <th className="th">Product</th>
                  <th className="th">Category</th>
                  <th className="th">Price</th>
                  <th className="th">Stock</th>
                  <th className="th">Tags</th>
                  <th className="th">Status</th>
                  <th className="th" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {products.map((product) => {
                  const discount = product.discount_percent || discountPercent(product.price_paise, product.mrp_paise);
                  return (
                    <tr key={product.id} className="transition hover:bg-brand-50/40">
                      <td className="td">
                        <div className="flex items-center gap-3">
                          <span className="h-11 w-11 shrink-0 overflow-hidden rounded-xl bg-brand-50">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={imageUrl(product.image_url)} alt={product.name} className="h-full w-full object-cover" />
                          </span>
                          <div className="min-w-0">
                            <p className="truncate font-semibold text-ink">{product.name}</p>
                            <p className="text-[11px] text-slate-400">{product.unit} · {product.weight_grams}g</p>
                          </div>
                        </div>
                      </td>
                      <td className="td text-slate-600">
                        {product.category ? `${product.category.icon} ${product.category.name}` : "—"}
                      </td>
                      <td className="td">
                        <span className="font-bold text-ink">{formatINR(product.price_paise)}</span>
                        {product.mrp_paise > product.price_paise ? (
                          <span className="ml-1.5 text-[11px] text-slate-400 line-through">{formatINR(product.mrp_paise)}</span>
                        ) : null}
                        {discount > 0 ? <span className="mt-0.5 block text-[11px] font-bold text-brand-600">-{discount}%</span> : null}
                      </td>
                      <td className="td">
                        <span
                          className={cn(
                            "rounded-full px-2 py-1 text-[11px] font-bold",
                            product.in_stock ? "bg-brand-100 text-brand-800" : "bg-rose-100 text-rose-700",
                          )}
                        >
                          {product.in_stock ? `${product.available_quantity} avail.` : "Out of stock"}
                        </span>
                      </td>
                      <td className="td">
                        <div className="flex flex-wrap gap-1">
                          {product.is_organic ? <Badge tone="brand">Organic</Badge> : null}
                          {product.is_bestseller ? <Badge tone="amber">Bestseller</Badge> : null}
                          {product.is_fresh_arrival ? <Badge tone="sky">New</Badge> : null}
                          {!product.is_organic && !product.is_bestseller && !product.is_fresh_arrival ? (
                            <span className="text-[11px] text-slate-400">—</span>
                          ) : null}
                        </div>
                      </td>
                      <td className="td">
                        <Badge tone={product.is_active ? "brand" : "slate"}>{product.is_active ? "Active" : "Hidden"}</Badge>
                      </td>
                      <td className="td text-right">
                        <div className="flex justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => openEdit(product)}
                            className="rounded-lg p-2 text-slate-400 transition hover:bg-brand-50 hover:text-brand-700"
                            aria-label={`Edit ${product.name}`}
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(product)}
                            disabled={!product.is_active}
                            className="rounded-lg p-2 text-slate-400 transition hover:bg-rose-50 hover:text-rose-600 disabled:opacity-30"
                            aria-label={`Deactivate ${product.name}`}
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Edit ${editing.name}` : "Add a product"}
        description="Pricing is entered in rupees; the API stores exact paise."
        size="xl"
      >
        <form onSubmit={save} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <Input
              label="Product name"
              value={form.name}
              onChange={(event) => setForm({ ...form, name: event.target.value })}
              placeholder="e.g. Organic Tomatoes"
              required
            />
            <Select
              label="Category"
              value={form.category_id}
              onChange={(event) => setForm({ ...form, category_id: event.target.value })}
              required
            >
              <option value="">Choose a category</option>
              {categories.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.icon} {item.name}
                </option>
              ))}
            </Select>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <Input
              label="Selling price (₹)"
              value={form.price}
              onChange={(event) => setForm({ ...form, price: event.target.value })}
              inputMode="decimal"
              placeholder="49"
              required
            />
            <Input
              label="MRP (₹)"
              value={form.mrp}
              onChange={(event) => setForm({ ...form, mrp: event.target.value })}
              inputMode="decimal"
              placeholder="60"
              required
            />
            <Input
              label="Unit"
              value={form.unit}
              onChange={(event) => setForm({ ...form, unit: event.target.value })}
              placeholder="500g / 1kg / 6 pcs"
              required
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <Input
              label="Weight (grams)"
              value={form.weight_grams}
              onChange={(event) => setForm({ ...form, weight_grams: event.target.value })}
              inputMode="numeric"
            />
            <Input
              label="Shelf life (days)"
              value={form.shelf_life_days}
              onChange={(event) => setForm({ ...form, shelf_life_days: event.target.value })}
              inputMode="numeric"
            />
            <Input
              label="GST (basis points)"
              value={form.tax_rate_bps}
              onChange={(event) => setForm({ ...form, tax_rate_bps: event.target.value })}
              inputMode="numeric"
              hint="e.g. 500 = 5%"
            />
          </div>

          <Input
            label="Freshness note"
            value={form.freshness_note}
            onChange={(event) => setForm({ ...form, freshness_note: event.target.value })}
            placeholder="Harvested this morning"
          />

          <div>
            <p className="field-label">Product image</p>
            <div className="flex flex-wrap gap-2">
              {IMAGE_OPTIONS.map((src) => (
                <button
                  key={src}
                  type="button"
                  onClick={() => setForm({ ...form, image_url: src })}
                  className={cn(
                    "h-14 w-14 overflow-hidden rounded-xl border-2 transition",
                    form.image_url === src ? "border-brand-500 ring-2 ring-brand-200" : "border-transparent hover:border-slate-300",
                  )}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={src} alt="Product option" className="h-full w-full object-cover" />
                </button>
              ))}
              <span className="grid h-14 w-14 place-items-center rounded-xl border border-dashed border-slate-300 text-slate-300">
                <ImagePlus className="h-5 w-5" />
              </span>
            </div>
            <Input
              className="mt-2"
              value={form.image_url}
              onChange={(event) => setForm({ ...form, image_url: event.target.value })}
              placeholder="/products/tomato.jpg"
            />
          </div>

          <Textarea
            label="Description"
            value={form.description}
            onChange={(event) => setForm({ ...form, description: event.target.value })}
            placeholder="Short, honest description shown on the product page"
            maxLength={3000}
          />

          {!editing ? (
            <div className="grid gap-3 sm:grid-cols-2">
              <Input
                label="Initial stock"
                value={form.initial_stock}
                onChange={(event) => setForm({ ...form, initial_stock: event.target.value })}
                inputMode="numeric"
                hint={warehouses[0] ? `Added to ${warehouses[0].name}` : "First active warehouse"}
              />
              <Input
                label="Low stock threshold"
                value={form.low_stock_threshold}
                onChange={(event) => setForm({ ...form, low_stock_threshold: event.target.value })}
                inputMode="numeric"
              />
            </div>
          ) : null}

          <div className="flex flex-wrap gap-4 rounded-2xl bg-slate-50 px-4 py-3">
            {[
              { key: "is_organic" as const, label: "Organic", icon: <Leaf className="h-3.5 w-3.5" /> },
              { key: "is_bestseller" as const, label: "Bestseller", icon: <Sparkles className="h-3.5 w-3.5" /> },
              { key: "is_fresh_arrival" as const, label: "Fresh arrival", icon: <Leaf className="h-3.5 w-3.5" /> },
              { key: "is_active" as const, label: "Active", icon: null },
            ].map((toggle) => (
              <label key={toggle.key} className="flex items-center gap-2 text-sm font-medium text-slate-700">
                <input
                  type="checkbox"
                  checked={form[toggle.key]}
                  onChange={(event) => setForm({ ...form, [toggle.key]: event.target.checked })}
                  className="h-4 w-4 rounded border-slate-300 text-brand-600 focus:ring-brand-500"
                />
                {toggle.icon}
                {toggle.label}
              </label>
            ))}
          </div>

          {formError ? <p className="rounded-xl bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">{formError}</p> : null}

          <div className="flex justify-end gap-2 pt-1">
            <Button type="button" variant="secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={saving}>
              {editing ? "Save changes" : "Create product"}
            </Button>
          </div>
        </form>
      </Modal>

      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Hide this product?"
        description="The product will be removed from the storefront but kept in order history."
        size="sm"
        footer={
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setDeleteTarget(null)}>
              Keep it
            </Button>
            <Button variant="danger" loading={deleting} onClick={() => void deactivate()}>
              Hide product
            </Button>
          </div>
        }
      >
        <p className="text-sm text-slate-600">
          <span className="font-semibold text-ink">{deleteTarget?.name}</span> will no longer be available for new orders.
        </p>
      </Modal>
    </div>
  );
}
