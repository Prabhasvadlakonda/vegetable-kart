export type Role = "customer" | "admin" | "delivery_partner";

export interface User {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  role: Role;
  is_active: boolean;
  created_at: string;
}

export interface Address {
  id: string;
  user_id: string;
  label: string;
  recipient_name: string;
  phone: string;
  line1: string;
  line2: string | null;
  landmark: string | null;
  city: string;
  state: string;
  pincode: string;
  latitude: number | null;
  longitude: number | null;
  is_default: boolean;
  created_at: string;
}

export interface Category {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  image_url: string | null;
  icon: string;
  sort_order: number;
  is_active: boolean;
  product_count: number;
}

export interface Product {
  id: string;
  category_id: string;
  name: string;
  slug: string;
  description: string | null;
  image_url: string;
  unit: string;
  weight_grams: number;
  freshness_note: string;
  is_organic: boolean;
  is_active: boolean;
  is_bestseller: boolean;
  is_fresh_arrival: boolean;
  price_paise: number;
  mrp_paise: number;
  discount_percent: number;
  tax_rate_bps: number;
  shelf_life_days: number;
  rating_avg: number;
  rating_count: number;
  available_quantity: number;
  in_stock: boolean;
  category: Category | null;
}

export interface ProductList {
  items: Product[];
  total: number;
  page: number;
  page_size: number;
}

export interface HomePayload {
  categories: Category[];
  bestsellers: Product[];
  fresh_arrivals: Product[];
  offers: Product[];
  recommended: Product[];
  eta_minutes: number;
  delivery_promise: string;
}

export interface Serviceability {
  serviceable: boolean;
  pincode: string;
  warehouse_id: string | null;
  warehouse_name: string | null;
  eta_minutes: number | null;
  delivery_fee_paise: number;
  free_delivery_threshold_paise: number;
  message: string;
}

export interface Review {
  id: string;
  rating: number;
  comment: string | null;
  created_at: string;
  user_name: string;
}

export interface CartItem {
  id: string;
  product_id: string;
  quantity: number;
  unit_price_paise: number;
  line_total_paise: number;
  product: Product;
}

export interface Cart {
  items: CartItem[];
  item_count: number;
  subtotal_paise: number;
  mrp_total_paise: number;
  savings_paise: number;
  delivery_fee_paise: number;
  packaging_fee_paise: number;
  gst_paise: number;
  total_paise: number;
  free_delivery_threshold_paise: number;
  free_delivery_remaining_paise: number;
}

export interface CouponValidation {
  valid: boolean;
  code: string;
  description: string | null;
  discount_paise: number;
  message: string;
}

export interface PublicCoupon {
  code: string;
  description: string;
  min_order_paise: number;
  discount_type: string;
  value: number;
}

export interface CheckoutLine {
  product_id: string;
  name: string;
  unit: string;
  quantity: number;
  unit_price_paise: number;
  line_total_paise: number;
  available: boolean;
}

export interface CheckoutPreview {
  serviceable: boolean;
  message: string;
  warehouse_id: string | null;
  warehouse_name: string | null;
  eta_minutes: number | null;
  lines: CheckoutLine[];
  item_count: number;
  subtotal_paise: number;
  mrp_total_paise: number;
  savings_paise: number;
  discount_paise: number;
  coupon_code: string | null;
  coupon_message: string | null;
  delivery_fee_paise: number;
  packaging_fee_paise: number;
  gst_paise: number;
  total_paise: number;
  payment_method: string;
  free_delivery_threshold_paise: number;
}

export interface OrderItem {
  id: string;
  product_id: string | null;
  product_name: string;
  product_slug: string;
  image_url: string | null;
  unit: string;
  quantity: number;
  unit_price_paise: number;
  mrp_paise: number;
  line_total_paise: number;
}

export interface OrderEvent {
  id: string;
  status: string;
  note: string | null;
  created_at: string;
}

export interface DeliveryTracking {
  id: string;
  status: string;
  partner_name: string | null;
  partner_phone: string | null;
  vehicle_type: string | null;
  vehicle_number: string | null;
  distance_km: number;
  assigned_at: string;
  picked_up_at: string | null;
  delivered_at: string | null;
  otp: string | null;
}

export type OrderStatus =
  | "PENDING"
  | "CONFIRMED"
  | "PACKING"
  | "READY_FOR_PICKUP"
  | "OUT_FOR_DELIVERY"
  | "DELIVERED"
  | "CANCELLED";

export interface Order {
  id: string;
  order_number: string;
  status: OrderStatus;
  payment_method: string;
  payment_status: string;
  refund_status: string;
  subtotal_paise: number;
  discount_paise: number;
  delivery_fee_paise: number;
  packaging_fee_paise: number;
  gst_paise: number;
  total_paise: number;
  coupon_code: string | null;
  recipient_name: string;
  phone: string;
  line1: string;
  line2: string | null;
  landmark: string | null;
  city: string;
  state: string;
  pincode: string;
  delivery_instructions: string | null;
  estimated_minutes: number;
  estimated_delivery_at: string | null;
  cancellation_reason: string | null;
  created_at: string;
  updated_at: string;
  confirmed_at: string | null;
  delivered_at: string | null;
  item_count: number;
  items: OrderItem[];
  events: OrderEvent[];
  delivery: DeliveryTracking | null;
  customer_name: string | null;
  customer_email: string | null;
  customer_phone: string | null;
  warehouse_name: string | null;
}

export interface OrderList {
  items: Order[];
  total: number;
  page: number;
  page_size: number;
}

export interface PaymentConfig {
  enabled: boolean;
  provider: string;
  key_id: string | null;
  mock_mode: boolean;
  currency: string;
}

export interface PaymentCreate {
  payment_id: string;
  order_id: string;
  order_number: string;
  provider_order_id: string;
  amount_paise: number;
  currency: string;
  key_id: string | null;
  mock: boolean;
  prefill_name: string | null;
  prefill_email: string | null;
  prefill_phone: string | null;
}

export interface Payment {
  id: string;
  order_id: string;
  provider: string;
  provider_order_id: string | null;
  provider_payment_id: string | null;
  amount_paise: number;
  status: string;
  method: string | null;
  verified_at: string | null;
}

export interface Notification {
  id: string;
  title: string;
  message: string;
  type: string;
  order_id: string | null;
  is_read: boolean;
  created_at: string;
}

export interface SalesPoint {
  date: string;
  revenue_paise: number;
  orders: number;
}

export interface TopProduct {
  product_id: string;
  name: string;
  quantity: number;
  revenue_paise: number;
  image_url: string | null;
}

export interface LowStock {
  inventory_id: string;
  product_id: string;
  product_name: string;
  warehouse_id: string;
  warehouse_name: string;
  available_quantity: number;
  threshold: number;
  unit: string;
  image_url: string | null;
}

export interface Metrics {
  revenue_paise: number;
  revenue_today_paise: number;
  total_orders: number;
  orders_today: number;
  active_customers: number;
  available_partners: number;
  total_products: number;
  low_stock_count: number;
  pending_orders: number;
  delivered_today: number;
  avg_order_value_paise: number;
  cancellation_rate: number;
  status_breakdown: Record<string, number>;
  sales_last_7_days: SalesPoint[];
  top_products: TopProduct[];
  low_stock: LowStock[];
}

export interface Report {
  period: string;
  start_date: string;
  end_date: string;
  series: SalesPoint[];
  total_revenue_paise: number;
  total_orders: number;
  avg_order_value_paise: number;
  top_products: TopProduct[];
}

export interface InventoryRow {
  id: string;
  product_id: string;
  product_name: string;
  product_slug: string;
  warehouse_id: string;
  warehouse_name: string;
  quantity: number;
  reserved_quantity: number;
  available_quantity: number;
  low_stock_threshold: number;
  is_low_stock: boolean;
  expiry_date: string | null;
  unit: string;
  image_url: string | null;
}

export interface Warehouse {
  id: string;
  name: string;
  code: string;
  address: string;
  city: string;
  pincode: string;
  serviceable_pincodes: string[];
  avg_prep_minutes: number;
  is_active: boolean;
}

export interface Customer {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  is_active: boolean;
  created_at: string;
  order_count: number;
  total_spent_paise: number;
  last_order_at: string | null;
  addresses: Address[];
}

export interface Partner {
  id: string;
  user_id: string;
  name: string;
  email: string;
  phone: string | null;
  is_active: boolean;
  vehicle_type: string;
  vehicle_number: string | null;
  license_number: string | null;
  is_available: boolean;
  is_verified: boolean;
  rating: number;
  total_deliveries: number;
  earnings_paise: number;
  active_orders: number;
}

export interface Coupon {
  id: string;
  code: string;
  description: string;
  discount_type: "percent" | "fixed";
  value: number;
  min_order_paise: number;
  max_discount_paise: number | null;
  usage_limit: number | null;
  used_count: number;
  valid_from: string | null;
  valid_until: string | null;
  first_order_only: boolean;
  is_active: boolean;
}

export interface DeliveryEarnings {
  total_paise: number;
  today_paise: number;
  week_paise: number;
  completed_deliveries: number;
  active_deliveries: number;
  deliveries: {
    delivery_id: string;
    order_id: string;
    order_number: string;
    fee_paise: number;
    distance_km: number;
    delivered_at: string | null;
    area: string;
  }[];
}

export interface DemandForecast {
  product_id: string;
  product_name: string;
  history: { date: string; quantity: number }[];
  avg_daily_units: number;
  forecast_next_7_days: number;
  weekday_factor: number;
  current_stock: number;
  stock_risk: string;
  recommendation: string;
}

export interface PriceTrend {
  product_id: string;
  product_name: string;
  current_price_paise: number;
  change_7d_pct: number;
  change_30d_pct: number;
  points: { date: string; price_paise: number }[];
  insight: string;
}

export interface Offer {
  title: string;
  message: string;
  code: string | null;
  discount_label: string;
  min_order_paise: number;
  kind: string;
}

export interface RecommendationItem {
  product: Product;
  reason: string;
  score: number;
}

export interface Recommendations {
  items: RecommendationItem[];
  strategy: string;
}

export interface SmartSearch {
  query: string;
  corrected_query: string | null;
  products: Product[];
  suggestions: string[];
}

export interface AuthResponse {
  access_token: string;
  token_type: string;
  expires_at: number;
  user: User;
}

export interface Me extends User {
  addresses: Address[];
  delivery_profile: {
    id: string;
    vehicle_type: string;
    vehicle_number: string | null;
    license_number: string | null;
    is_available: boolean;
    is_verified: boolean;
    rating: number;
    total_deliveries: number;
    earnings_paise: number;
  } | null;
}

export interface DeliveryProfile {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  vehicle_type: string;
  vehicle_number: string | null;
  rating: number;
  total_deliveries: number;
  earnings_paise: number;
  is_available: boolean;
}
