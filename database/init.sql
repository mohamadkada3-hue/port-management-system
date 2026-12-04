-- تفعيل إضافة توليد المعرفات الفريدة UUID
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ==========================================
-- 1. الحوكمة والصلاحيات وسجل التدقيق (RBAC & Audit)
-- ==========================================
CREATE TABLE roles (
    id SERIAL PRIMARY KEY,
    code VARCHAR(50) UNIQUE NOT NULL, -- SUPER_ADMIN, MARINE_OPS, YARD_PLANNER, CUSTOMS, ACCOUNTANT, GATE_SECURITY
    name_ar VARCHAR(100) NOT NULL
);

INSERT INTO roles (code, name_ar) VALUES
('SUPER_ADMIN', 'مدير النظام'),
('MARINE_OPS', 'مدير العمليات البحرية / برج المراقبة'),
('YARD_PLANNER', 'مراقب الساحة والمستودعات'),
('CUSTOMS', 'موظف التخليص والجمارك'),
('ACCOUNTANT', 'المحاسب المالي'),
('GATE_SECURITY', 'موظف البوابة والأمن');

CREATE TABLE users (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    username VARCHAR(50) UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    full_name VARCHAR(150) NOT NULL,
    role_id INT REFERENCES roles(id) NOT NULL,
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE audit_logs (
    id BIGSERIAL PRIMARY KEY,
    user_id UUID REFERENCES users(id),
    action VARCHAR(50) NOT NULL, -- INSERT, UPDATE, DELETE, APPROVE_CUSTOMS, GATE_OUT
    table_name VARCHAR(50) NOT NULL,
    record_id VARCHAR(100) NOT NULL,
    old_values JSONB,
    new_values JSONB,
    ip_address VARCHAR(45),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- ==========================================
-- 2. السفن والأرصفة (Vessels & Berths)
-- ==========================================
CREATE TABLE berths (
    id SERIAL PRIMARY KEY,
    berth_number VARCHAR(20) UNIQUE NOT NULL,
    max_length_meters DECIMAL(6,2) NOT NULL,
    max_draft_meters DECIMAL(5,2) NOT NULL,
    status VARCHAR(20) DEFAULT 'AVAILABLE' CHECK (status IN ('AVAILABLE', 'OCCUPIED', 'MAINTENANCE'))
);

CREATE TABLE vessels (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    imo_number VARCHAR(20) UNIQUE NOT NULL,
    name VARCHAR(150) NOT NULL,
    flag_country VARCHAR(100),
    length_meters DECIMAL(6,2) NOT NULL,
    draft_meters DECIMAL(5,2) NOT NULL,
    gross_tonnage DECIMAL(12,2) NOT NULL
);

CREATE TABLE voyages (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    voyage_number VARCHAR(50) NOT NULL,
    vessel_id UUID REFERENCES vessels(id) NOT NULL,
    berth_id INT REFERENCES berths(id),
    eta TIMESTAMP NOT NULL,
    ata TIMESTAMP, -- الوصول الفعلي
    atd TIMESTAMP, -- المغادرة الفعلية
    pilotage_used BOOLEAN DEFAULT TRUE,
    towage_count INT DEFAULT 0,
    status VARCHAR(30) DEFAULT 'SCHEDULED' CHECK (status IN ('SCHEDULED', 'BERTHED', 'DEPARTED'))
);

-- ==========================================
-- 3. الساحات والمستودعات والمعدات (Yards & Equipment)
-- ==========================================
CREATE TABLE storage_zones (
    id SERIAL PRIMARY KEY,
    code VARCHAR(30) UNIQUE NOT NULL,
    name_ar VARCHAR(100) NOT NULL,
    zone_type VARCHAR(20) CHECK (zone_type IN ('CONTAINER_YARD', 'WAREHOUSE', 'SILO')),
    total_area_sqm DECIMAL(12,2) NOT NULL,
    used_area_sqm DECIMAL(12,2) DEFAULT 0
);

CREATE TABLE equipment (
    id SERIAL PRIMARY KEY,
    code VARCHAR(30) UNIQUE NOT NULL,
    name_ar VARCHAR(100) NOT NULL,
    equipment_type VARCHAR(30) CHECK (equipment_type IN ('CRANE', 'FORKLIFT', 'INTERNAL_TRUCK')),
    hourly_rate DECIMAL(10,2) NOT NULL,
    total_operating_hours DECIMAL(10,2) DEFAULT 0,
    maintenance_interval_hours DECIMAL(10,2) DEFAULT 500,
    status VARCHAR(20) DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE', 'IN_USE', 'MAINTENANCE'))
);

-- ==========================================
-- 4. البوالص والحاويات والبضائع السائبة (Manifests & Cargo)
-- ==========================================
CREATE TABLE manifests (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    bl_number VARCHAR(50) UNIQUE NOT NULL, -- رقم بوليصة الشحن
    voyage_id UUID REFERENCES voyages(id) NOT NULL,
    consignee_name VARCHAR(200) NOT NULL, -- اسم التاجر / المستورد
    cargo_category VARCHAR(20) CHECK (cargo_category IN ('CONTAINER', 'BULK_GENERAL')),
    customs_status VARCHAR(20) DEFAULT 'PENDING' CHECK (customs_status IN ('PENDING', 'INSPECTING', 'CLEARED', 'HOLD')),
    customs_cleared_by UUID REFERENCES users(id),
    customs_cleared_at TIMESTAMP,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- جدول الحاويات (تتبع بالوحدة)
CREATE TABLE containers (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    manifest_id UUID REFERENCES manifests(id) NOT NULL,
    container_number VARCHAR(20) UNIQUE NOT NULL,
    size_type VARCHAR(10) CHECK (size_type IN ('20FT', '40FT', '40HC', 'REEFER')),
    weight_tons DECIMAL(8,2) NOT NULL,
    zone_id INT REFERENCES storage_zones(id),
    grid_location VARCHAR(50), -- مثال: A-04-02-1
    status VARCHAR(25) DEFAULT 'ON_VESSEL' CHECK (status IN ('ON_VESSEL', 'IN_YARD', 'READY_FOR_GATE', 'GATED_OUT')),
    gated_in_at TIMESTAMP,
    gated_out_at TIMESTAMP
);

-- جدول البضائع العامة والسائبة (تتبع بالطن والمتر المربع + خروج مجزأ)
CREATE TABLE bulk_cargos (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    manifest_id UUID REFERENCES manifests(id) NOT NULL,
    description_ar VARCHAR(200) NOT NULL,
    zone_id INT REFERENCES storage_zones(id),
    initial_weight_tons DECIMAL(12,3) NOT NULL,
    remaining_weight_tons DECIMAL(12,3) NOT NULL, -- ينقص مع كل شاحنة قبان
    occupied_area_sqm DECIMAL(10,2) NOT NULL,
    status VARCHAR(25) DEFAULT 'IN_STORAGE' CHECK (status IN ('IN_STORAGE', 'PARTIALLY_RELEASED', 'COMPLETED')),
    stored_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- سجل تشغيل المعدات المربوط بالبوليصة
CREATE TABLE equipment_logs (
    id SERIAL PRIMARY KEY,
    equipment_id INT REFERENCES equipment(id) NOT NULL,
    manifest_id UUID REFERENCES manifests(id) NOT NULL,
    hours_worked DECIMAL(6,2) NOT NULL,
    logged_by UUID REFERENCES users(id),
    logged_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- ==========================================
-- 5. التعرفة والفوترة الآلية (Tariffs & Billing)
-- ==========================================
CREATE TABLE tariff_rates (
    id SERIAL PRIMARY KEY,
    service_code VARCHAR(50) UNIQUE NOT NULL, -- BERTH_HOUR, CONTAINER_20_DAY, BULK_TON_STORAGE, AREA_SQM_DAY
    description_ar VARCHAR(150) NOT NULL,
    unit_type VARCHAR(20) CHECK (unit_type IN ('UNIT', 'TON', 'SQM', 'HOUR')),
    rate_amount DECIMAL(12,2) NOT NULL,
    free_grace_days INT DEFAULT 5,
    overdue_multiplier DECIMAL(4,2) DEFAULT 1.50 -- مضاعف الغرامة بعد فترة السماح
);

CREATE TABLE invoices (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    invoice_number VARCHAR(50) UNIQUE NOT NULL,
    manifest_id UUID REFERENCES manifests(id) NOT NULL,
    subtotal DECIMAL(14,2) NOT NULL,
    tax_amount DECIMAL(14,2) DEFAULT 0,
    total_amount DECIMAL(14,2) NOT NULL,
    payment_status VARCHAR(20) DEFAULT 'UNPAID' CHECK (payment_status IN ('UNPAID', 'PAID', 'CANCELLED')),
    currency VARCHAR(10) DEFAULT 'USD',
    paid_at TIMESTAMP,
    issued_by UUID REFERENCES users(id),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE invoice_items (
    id SERIAL PRIMARY KEY,
    invoice_id UUID REFERENCES invoices(id) ON DELETE CASCADE,
    description_ar VARCHAR(200) NOT NULL,
    quantity DECIMAL(12,3) NOT NULL,
    unit_price DECIMAL(12,2) NOT NULL,
    total_price DECIMAL(14,2) NOT NULL
);

-- ==========================================
-- 6. البوابات، ميزان القبان، والتصاريح الديناميكية
-- ==========================================
CREATE TABLE pass_templates (
    id SERIAL PRIMARY KEY,
    code VARCHAR(50) UNIQUE NOT NULL,
    title_ar VARCHAR(100) NOT NULL,
    requires_customs_clearance BOOLEAN DEFAULT TRUE,
    requires_payment BOOLEAN DEFAULT TRUE,
    is_active BOOLEAN DEFAULT TRUE, -- يمكن للمدير تفعيلها أو تعطيلها
    custom_fields JSONB -- حقول إضافية يحددها المدير عند إنشاء نوع تصريح جديد
);

INSERT INTO pass_templates (code, title_ar, requires_customs_clearance, requires_payment) VALUES
('TRUCK_CARGO_EXIT', 'تصريح خروج شاحنة بضائع', TRUE, TRUE),
('TRUCK_EMPTY_ENTRY', 'تصريح دخول شاحنة فارغة للتحميل', TRUE, FALSE);

CREATE TABLE gate_passes (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    pass_number VARCHAR(50) UNIQUE NOT NULL,
    qr_token UUID UNIQUE DEFAULT uuid_generate_v4(),
    template_id INT REFERENCES pass_templates(id) NOT NULL,
    manifest_id UUID REFERENCES manifests(id),
    container_id UUID REFERENCES containers(id),
    truck_plate VARCHAR(30) NOT NULL,
    driver_name VARCHAR(150) NOT NULL,
    driver_national_id VARCHAR(30) NOT NULL,
    status VARCHAR(20) DEFAULT 'ISSUED' CHECK (status IN ('ISSUED', 'ENTERED', 'EXITED', 'REVOKED')),
    entered_at TIMESTAMP,
    exited_at TIMESTAMP,
    issued_by UUID REFERENCES users(id),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE weighbridge_tickets (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    ticket_number VARCHAR(50) UNIQUE NOT NULL,
    gate_pass_id UUID REFERENCES gate_passes(id) NOT NULL,
    bulk_cargo_id UUID REFERENCES bulk_cargos(id) NOT NULL,
    tare_weight_tons DECIMAL(10,3) NOT NULL,  -- وزن الشاحنة فارغة
    gross_weight_tons DECIMAL(10,3) NOT NULL, -- وزن الشاحنة محملة
    net_weight_tons DECIMAL(10,3) GENERATED ALWAYS AS (gross_weight_tons - tare_weight_tons) STORED,
    entry_mode VARCHAR(15) CHECK (entry_mode IN ('AUTO_SCALE', 'MANUAL')),
    manual_receipt_ref VARCHAR(50), -- إلزامي في حال الإدخال اليدوي
    recorded_by UUID REFERENCES users(id) NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
