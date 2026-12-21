-- Vegetable Kart PostgreSQL schema (generated from SQLAlchemy models)
-- Use Alembic for migrations: `alembic upgrade head`

CREATE TABLE categories (
	id VARCHAR(36) NOT NULL, 
	name VARCHAR(100) NOT NULL, 
	slug VARCHAR(120) NOT NULL, 
	description VARCHAR(400), 
	image_url VARCHAR(500), 
	icon VARCHAR(20) NOT NULL, 
	sort_order INTEGER NOT NULL, 
	is_active BOOLEAN NOT NULL, 
	created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	updated_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	CONSTRAINT pk_categories PRIMARY KEY (id)
);
CREATE UNIQUE INDEX ix_categories_slug ON categories (slug);

CREATE TABLE coupons (
	id VARCHAR(36) NOT NULL, 
	code VARCHAR(40) NOT NULL, 
	description VARCHAR(255) NOT NULL, 
	discount_type VARCHAR(16) NOT NULL, 
	value INTEGER NOT NULL, 
	min_order_paise INTEGER NOT NULL, 
	max_discount_paise INTEGER, 
	usage_limit INTEGER, 
	used_count INTEGER NOT NULL, 
	valid_from TIMESTAMP WITH TIME ZONE, 
	valid_until TIMESTAMP WITH TIME ZONE, 
	first_order_only BOOLEAN NOT NULL, 
	is_active BOOLEAN NOT NULL, 
	created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	updated_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	CONSTRAINT pk_coupons PRIMARY KEY (id)
);
CREATE UNIQUE INDEX ix_coupons_code ON coupons (code);

CREATE TABLE users (
	id VARCHAR(36) NOT NULL, 
	name VARCHAR(120) NOT NULL, 
	email VARCHAR(255) NOT NULL, 
	phone VARCHAR(20), 
	password_hash VARCHAR(255) NOT NULL, 
	role VARCHAR(32) NOT NULL, 
	is_active BOOLEAN NOT NULL, 
	last_login_at TIMESTAMP WITH TIME ZONE, 
	created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	updated_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	CONSTRAINT pk_users PRIMARY KEY (id)
);
CREATE INDEX ix_users_phone ON users (phone);
CREATE INDEX ix_users_role ON users (role);
CREATE UNIQUE INDEX ix_users_email ON users (email);

CREATE TABLE warehouses (
	id VARCHAR(36) NOT NULL, 
	name VARCHAR(120) NOT NULL, 
	code VARCHAR(40) NOT NULL, 
	address VARCHAR(255) NOT NULL, 
	city VARCHAR(80) NOT NULL, 
	pincode VARCHAR(10) NOT NULL, 
	latitude FLOAT, 
	longitude FLOAT, 
	serviceable_pincodes JSON NOT NULL, 
	delivery_radius_km FLOAT NOT NULL, 
	avg_prep_minutes INTEGER NOT NULL, 
	is_active BOOLEAN NOT NULL, 
	created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	updated_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	CONSTRAINT pk_warehouses PRIMARY KEY (id), 
	CONSTRAINT uq_warehouses_code UNIQUE (code)
);

CREATE TABLE addresses (
	id VARCHAR(36) NOT NULL, 
	user_id VARCHAR(36) NOT NULL, 
	label VARCHAR(40) NOT NULL, 
	recipient_name VARCHAR(120) NOT NULL, 
	phone VARCHAR(20) NOT NULL, 
	line1 VARCHAR(255) NOT NULL, 
	line2 VARCHAR(255), 
	landmark VARCHAR(160), 
	city VARCHAR(80) NOT NULL, 
	state VARCHAR(80) NOT NULL, 
	pincode VARCHAR(10) NOT NULL, 
	latitude FLOAT, 
	longitude FLOAT, 
	is_default BOOLEAN NOT NULL, 
	created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	updated_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	CONSTRAINT pk_addresses PRIMARY KEY (id), 
	CONSTRAINT fk_addresses_user_id_users FOREIGN KEY(user_id) REFERENCES users (id) ON DELETE CASCADE
);
CREATE INDEX ix_addresses_pincode ON addresses (pincode);
CREATE INDEX ix_addresses_user_pincode ON addresses (user_id, pincode);
CREATE INDEX ix_addresses_user_id ON addresses (user_id);

CREATE TABLE carts (
	id VARCHAR(36) NOT NULL, 
	user_id VARCHAR(36) NOT NULL, 
	created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	updated_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	CONSTRAINT pk_carts PRIMARY KEY (id), 
	CONSTRAINT fk_carts_user_id_users FOREIGN KEY(user_id) REFERENCES users (id) ON DELETE CASCADE
);
CREATE UNIQUE INDEX ix_carts_user_id ON carts (user_id);

CREATE TABLE delivery_partners (
	id VARCHAR(36) NOT NULL, 
	user_id VARCHAR(36) NOT NULL, 
	vehicle_type VARCHAR(40) NOT NULL, 
	vehicle_number VARCHAR(30), 
	license_number VARCHAR(40), 
	is_available BOOLEAN NOT NULL, 
	is_verified BOOLEAN NOT NULL, 
	current_latitude FLOAT, 
	current_longitude FLOAT, 
	rating FLOAT NOT NULL, 
	total_deliveries INTEGER NOT NULL, 
	earnings_paise INTEGER NOT NULL, 
	created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	updated_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	CONSTRAINT pk_delivery_partners PRIMARY KEY (id), 
	CONSTRAINT fk_delivery_partners_user_id_users FOREIGN KEY(user_id) REFERENCES users (id) ON DELETE CASCADE
);
CREATE UNIQUE INDEX ix_delivery_partners_user_id ON delivery_partners (user_id);
CREATE INDEX ix_delivery_partners_is_available ON delivery_partners (is_available);

CREATE TABLE products (
	id VARCHAR(36) NOT NULL, 
	category_id VARCHAR(36) NOT NULL, 
	name VARCHAR(160) NOT NULL, 
	slug VARCHAR(180) NOT NULL, 
	description TEXT, 
	image_url VARCHAR(500) NOT NULL, 
	unit VARCHAR(40) NOT NULL, 
	weight_grams INTEGER NOT NULL, 
	freshness_note VARCHAR(120) NOT NULL, 
	is_organic BOOLEAN NOT NULL, 
	is_active BOOLEAN NOT NULL, 
	is_bestseller BOOLEAN NOT NULL, 
	is_fresh_arrival BOOLEAN NOT NULL, 
	price_paise INTEGER NOT NULL, 
	mrp_paise INTEGER NOT NULL, 
	cost_price_paise INTEGER NOT NULL, 
	tax_rate_bps INTEGER NOT NULL, 
	shelf_life_days INTEGER NOT NULL, 
	rating_avg FLOAT NOT NULL, 
	rating_count INTEGER NOT NULL, 
	created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	updated_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	CONSTRAINT pk_products PRIMARY KEY (id), 
	CONSTRAINT fk_products_category_id_categories FOREIGN KEY(category_id) REFERENCES categories (id)
);
CREATE UNIQUE INDEX ix_products_slug ON products (slug);
CREATE INDEX ix_products_category_active ON products (category_id, is_active);
CREATE INDEX ix_products_category_id ON products (category_id);
CREATE INDEX ix_products_is_active ON products (is_active);
CREATE INDEX ix_products_name ON products (name);

CREATE TABLE cart_items (
	id VARCHAR(36) NOT NULL, 
	cart_id VARCHAR(36) NOT NULL, 
	product_id VARCHAR(36) NOT NULL, 
	quantity INTEGER NOT NULL, 
	unit_price_paise INTEGER NOT NULL, 
	created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	updated_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	CONSTRAINT pk_cart_items PRIMARY KEY (id), 
	CONSTRAINT uq_cart_items_cart_product UNIQUE (cart_id, product_id), 
	CONSTRAINT fk_cart_items_cart_id_carts FOREIGN KEY(cart_id) REFERENCES carts (id) ON DELETE CASCADE, 
	CONSTRAINT fk_cart_items_product_id_products FOREIGN KEY(product_id) REFERENCES products (id)
);
CREATE INDEX ix_cart_items_cart_id ON cart_items (cart_id);
CREATE INDEX ix_cart_items_product_id ON cart_items (product_id);

CREATE TABLE inventory (
	id VARCHAR(36) NOT NULL, 
	product_id VARCHAR(36) NOT NULL, 
	warehouse_id VARCHAR(36) NOT NULL, 
	quantity INTEGER NOT NULL, 
	reserved_quantity INTEGER NOT NULL, 
	low_stock_threshold INTEGER NOT NULL, 
	expiry_date DATE, 
	created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	updated_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	CONSTRAINT pk_inventory PRIMARY KEY (id), 
	CONSTRAINT uq_inventory_product_warehouse UNIQUE (product_id, warehouse_id), 
	CONSTRAINT fk_inventory_product_id_products FOREIGN KEY(product_id) REFERENCES products (id) ON DELETE CASCADE, 
	CONSTRAINT fk_inventory_warehouse_id_warehouses FOREIGN KEY(warehouse_id) REFERENCES warehouses (id) ON DELETE CASCADE
);
CREATE INDEX ix_inventory_product_id ON inventory (product_id);
CREATE INDEX ix_inventory_warehouse_low ON inventory (warehouse_id, low_stock_threshold);
CREATE INDEX ix_inventory_warehouse_id ON inventory (warehouse_id);

CREATE TABLE orders (
	id VARCHAR(36) NOT NULL, 
	order_number VARCHAR(32) NOT NULL, 
	user_id VARCHAR(36) NOT NULL, 
	warehouse_id VARCHAR(36) NOT NULL, 
	delivery_partner_id VARCHAR(36), 
	coupon_id VARCHAR(36), 
	coupon_code VARCHAR(40), 
	status VARCHAR(32) NOT NULL, 
	payment_method VARCHAR(20) NOT NULL, 
	payment_status VARCHAR(20) NOT NULL, 
	refund_status VARCHAR(20) NOT NULL, 
	subtotal_paise INTEGER NOT NULL, 
	discount_paise INTEGER NOT NULL, 
	delivery_fee_paise INTEGER NOT NULL, 
	packaging_fee_paise INTEGER NOT NULL, 
	gst_paise INTEGER NOT NULL, 
	total_paise INTEGER NOT NULL, 
	recipient_name VARCHAR(120) NOT NULL, 
	phone VARCHAR(20) NOT NULL, 
	line1 VARCHAR(255) NOT NULL, 
	line2 VARCHAR(255), 
	landmark VARCHAR(160), 
	city VARCHAR(80) NOT NULL, 
	state VARCHAR(80) NOT NULL, 
	pincode VARCHAR(10) NOT NULL, 
	latitude FLOAT, 
	longitude FLOAT, 
	delivery_instructions VARCHAR(400), 
	estimated_minutes INTEGER NOT NULL, 
	estimated_delivery_at TIMESTAMP WITH TIME ZONE, 
	stock_deducted BOOLEAN NOT NULL, 
	cancellation_reason VARCHAR(400), 
	confirmed_at TIMESTAMP WITH TIME ZONE, 
	delivered_at TIMESTAMP WITH TIME ZONE, 
	created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	updated_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	CONSTRAINT pk_orders PRIMARY KEY (id), 
	CONSTRAINT fk_orders_user_id_users FOREIGN KEY(user_id) REFERENCES users (id), 
	CONSTRAINT fk_orders_warehouse_id_warehouses FOREIGN KEY(warehouse_id) REFERENCES warehouses (id), 
	CONSTRAINT fk_orders_delivery_partner_id_delivery_partners FOREIGN KEY(delivery_partner_id) REFERENCES delivery_partners (id), 
	CONSTRAINT fk_orders_coupon_id_coupons FOREIGN KEY(coupon_id) REFERENCES coupons (id)
);
CREATE INDEX ix_orders_status ON orders (status);
CREATE UNIQUE INDEX ix_orders_order_number ON orders (order_number);
CREATE INDEX ix_orders_user_created ON orders (user_id, created_at);
CREATE INDEX ix_orders_partner ON orders (delivery_partner_id);
CREATE INDEX ix_orders_user_id ON orders (user_id);
CREATE INDEX ix_orders_warehouse_id ON orders (warehouse_id);
CREATE INDEX ix_orders_status_created ON orders (status, created_at);

CREATE TABLE price_history (
	id VARCHAR(36) NOT NULL, 
	product_id VARCHAR(36) NOT NULL, 
	price_paise INTEGER NOT NULL, 
	recorded_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	CONSTRAINT pk_price_history PRIMARY KEY (id), 
	CONSTRAINT fk_price_history_product_id_products FOREIGN KEY(product_id) REFERENCES products (id) ON DELETE CASCADE
);
CREATE INDEX ix_price_history_product_date ON price_history (product_id, recorded_at);
CREATE INDEX ix_price_history_product_id ON price_history (product_id);

CREATE TABLE product_views (
	id VARCHAR(36) NOT NULL, 
	user_id VARCHAR(36), 
	session_key VARCHAR(80), 
	product_id VARCHAR(36) NOT NULL, 
	viewed_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	CONSTRAINT pk_product_views PRIMARY KEY (id), 
	CONSTRAINT fk_product_views_user_id_users FOREIGN KEY(user_id) REFERENCES users (id) ON DELETE SET NULL, 
	CONSTRAINT fk_product_views_product_id_products FOREIGN KEY(product_id) REFERENCES products (id) ON DELETE CASCADE
);
CREATE INDEX ix_product_views_product_id ON product_views (product_id);
CREATE INDEX ix_product_views_user_date ON product_views (user_id, viewed_at);

CREATE TABLE deliveries (
	id VARCHAR(36) NOT NULL, 
	order_id VARCHAR(36) NOT NULL, 
	partner_id VARCHAR(36) NOT NULL, 
	status VARCHAR(30) NOT NULL, 
	distance_km FLOAT NOT NULL, 
	fee_paise INTEGER NOT NULL, 
	otp VARCHAR(6) NOT NULL, 
	assigned_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	picked_up_at TIMESTAMP WITH TIME ZONE, 
	delivered_at TIMESTAMP WITH TIME ZONE, 
	proof_note VARCHAR(255), 
	created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	updated_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	CONSTRAINT pk_deliveries PRIMARY KEY (id), 
	CONSTRAINT fk_deliveries_order_id_orders FOREIGN KEY(order_id) REFERENCES orders (id) ON DELETE CASCADE, 
	CONSTRAINT fk_deliveries_partner_id_delivery_partners FOREIGN KEY(partner_id) REFERENCES delivery_partners (id)
);
CREATE UNIQUE INDEX ix_deliveries_order_id ON deliveries (order_id);
CREATE INDEX ix_deliveries_partner_id ON deliveries (partner_id);

CREATE TABLE notifications (
	id VARCHAR(36) NOT NULL, 
	user_id VARCHAR(36) NOT NULL, 
	title VARCHAR(140) NOT NULL, 
	message VARCHAR(500) NOT NULL, 
	type VARCHAR(30) NOT NULL, 
	order_id VARCHAR(36), 
	is_read BOOLEAN NOT NULL, 
	created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	CONSTRAINT pk_notifications PRIMARY KEY (id), 
	CONSTRAINT fk_notifications_user_id_users FOREIGN KEY(user_id) REFERENCES users (id) ON DELETE CASCADE, 
	CONSTRAINT fk_notifications_order_id_orders FOREIGN KEY(order_id) REFERENCES orders (id) ON DELETE SET NULL
);
CREATE INDEX ix_notifications_user_read ON notifications (user_id, is_read);
CREATE INDEX ix_notifications_user_id ON notifications (user_id);

CREATE TABLE order_events (
	id VARCHAR(36) NOT NULL, 
	order_id VARCHAR(36) NOT NULL, 
	status VARCHAR(32) NOT NULL, 
	note VARCHAR(400), 
	actor_id VARCHAR(36), 
	created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	CONSTRAINT pk_order_events PRIMARY KEY (id), 
	CONSTRAINT fk_order_events_order_id_orders FOREIGN KEY(order_id) REFERENCES orders (id) ON DELETE CASCADE
);
CREATE INDEX ix_order_events_order_id ON order_events (order_id);

CREATE TABLE order_items (
	id VARCHAR(36) NOT NULL, 
	order_id VARCHAR(36) NOT NULL, 
	product_id VARCHAR(36), 
	product_name VARCHAR(160) NOT NULL, 
	product_slug VARCHAR(180) NOT NULL, 
	image_url VARCHAR(500), 
	unit VARCHAR(40) NOT NULL, 
	quantity INTEGER NOT NULL, 
	unit_price_paise INTEGER NOT NULL, 
	mrp_paise INTEGER NOT NULL, 
	line_total_paise INTEGER NOT NULL, 
	tax_rate_bps INTEGER NOT NULL, 
	created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	updated_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	CONSTRAINT pk_order_items PRIMARY KEY (id), 
	CONSTRAINT fk_order_items_order_id_orders FOREIGN KEY(order_id) REFERENCES orders (id) ON DELETE CASCADE, 
	CONSTRAINT fk_order_items_product_id_products FOREIGN KEY(product_id) REFERENCES products (id)
);
CREATE INDEX ix_order_items_product_id ON order_items (product_id);
CREATE INDEX ix_order_items_order_id ON order_items (order_id);

CREATE TABLE payments (
	id VARCHAR(36) NOT NULL, 
	order_id VARCHAR(36) NOT NULL, 
	provider VARCHAR(30) NOT NULL, 
	provider_order_id VARCHAR(120), 
	provider_payment_id VARCHAR(120), 
	amount_paise INTEGER NOT NULL, 
	status VARCHAR(20) NOT NULL, 
	method VARCHAR(30), 
	signature VARCHAR(255), 
	failure_reason VARCHAR(255), 
	verified_at TIMESTAMP WITH TIME ZONE, 
	created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	updated_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	CONSTRAINT pk_payments PRIMARY KEY (id), 
	CONSTRAINT fk_payments_order_id_orders FOREIGN KEY(order_id) REFERENCES orders (id) ON DELETE CASCADE, 
	CONSTRAINT uq_payments_provider_payment_id UNIQUE (provider_payment_id)
);
CREATE INDEX ix_payments_provider_order_id ON payments (provider_order_id);
CREATE INDEX ix_payments_order_id ON payments (order_id);
CREATE INDEX ix_payments_order_status ON payments (order_id, status);

CREATE TABLE reviews (
	id VARCHAR(36) NOT NULL, 
	user_id VARCHAR(36) NOT NULL, 
	product_id VARCHAR(36) NOT NULL, 
	order_id VARCHAR(36), 
	rating INTEGER NOT NULL, 
	comment VARCHAR(600), 
	created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	updated_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	CONSTRAINT pk_reviews PRIMARY KEY (id), 
	CONSTRAINT uq_reviews_user_product UNIQUE (user_id, product_id), 
	CONSTRAINT fk_reviews_user_id_users FOREIGN KEY(user_id) REFERENCES users (id) ON DELETE CASCADE, 
	CONSTRAINT fk_reviews_product_id_products FOREIGN KEY(product_id) REFERENCES products (id) ON DELETE CASCADE, 
	CONSTRAINT fk_reviews_order_id_orders FOREIGN KEY(order_id) REFERENCES orders (id)
);
CREATE INDEX ix_reviews_product_id ON reviews (product_id);
CREATE INDEX ix_reviews_user_id ON reviews (user_id);
