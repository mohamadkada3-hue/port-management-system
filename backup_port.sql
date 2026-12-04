--
-- PostgreSQL database dump
--

\restrict bl4ESLRIDSvREu2UAtCGge2ic1sZVR99sBEjigKfsig44M04uundpgAkOLeV2Wa

-- Dumped from database version 16.16
-- Dumped by pg_dump version 16.16

SET statement_timeout = 0;
SET lock_timeout = 0;
SET idle_in_transaction_session_timeout = 0;
SET client_encoding = 'UTF8';
SET standard_conforming_strings = on;
SELECT pg_catalog.set_config('search_path', '', false);
SET check_function_bodies = false;
SET xmloption = content;
SET client_min_messages = warning;
SET row_security = off;

--
-- Name: uuid-ossp; Type: EXTENSION; Schema: -; Owner: -
--

CREATE EXTENSION IF NOT EXISTS "uuid-ossp" WITH SCHEMA public;


--
-- Name: EXTENSION "uuid-ossp"; Type: COMMENT; Schema: -; Owner: 
--

COMMENT ON EXTENSION "uuid-ossp" IS 'generate universally unique identifiers (UUIDs)';


SET default_tablespace = '';

SET default_table_access_method = heap;

--
-- Name: audit_logs; Type: TABLE; Schema: public; Owner: port_admin
--

CREATE TABLE public.audit_logs (
    id bigint NOT NULL,
    user_id uuid,
    action character varying(50) NOT NULL,
    table_name character varying(50) NOT NULL,
    record_id character varying(100) NOT NULL,
    old_values jsonb,
    new_values jsonb,
    ip_address character varying(45),
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP
);


ALTER TABLE public.audit_logs OWNER TO port_admin;

--
-- Name: audit_logs_id_seq; Type: SEQUENCE; Schema: public; Owner: port_admin
--

CREATE SEQUENCE public.audit_logs_id_seq
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.audit_logs_id_seq OWNER TO port_admin;

--
-- Name: audit_logs_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: port_admin
--

ALTER SEQUENCE public.audit_logs_id_seq OWNED BY public.audit_logs.id;


--
-- Name: berths; Type: TABLE; Schema: public; Owner: port_admin
--

CREATE TABLE public.berths (
    id integer NOT NULL,
    berth_number character varying(20) NOT NULL,
    max_length_meters numeric(6,2) NOT NULL,
    max_draft_meters numeric(5,2) NOT NULL,
    status character varying(20) DEFAULT 'AVAILABLE'::character varying,
    CONSTRAINT berths_status_check CHECK (((status)::text = ANY ((ARRAY['AVAILABLE'::character varying, 'OCCUPIED'::character varying, 'MAINTENANCE'::character varying])::text[])))
);


ALTER TABLE public.berths OWNER TO port_admin;

--
-- Name: berths_id_seq; Type: SEQUENCE; Schema: public; Owner: port_admin
--

CREATE SEQUENCE public.berths_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.berths_id_seq OWNER TO port_admin;

--
-- Name: berths_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: port_admin
--

ALTER SEQUENCE public.berths_id_seq OWNED BY public.berths.id;


--
-- Name: bulk_cargos; Type: TABLE; Schema: public; Owner: port_admin
--

CREATE TABLE public.bulk_cargos (
    id uuid DEFAULT public.uuid_generate_v4() NOT NULL,
    manifest_id uuid NOT NULL,
    description_ar character varying(200) NOT NULL,
    zone_id integer,
    initial_weight_tons numeric(12,3) NOT NULL,
    remaining_weight_tons numeric(12,3) NOT NULL,
    occupied_area_sqm numeric(10,2) NOT NULL,
    status character varying(25) DEFAULT 'IN_STORAGE'::character varying,
    stored_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT bulk_cargos_status_check CHECK (((status)::text = ANY ((ARRAY['IN_STORAGE'::character varying, 'PARTIALLY_RELEASED'::character varying, 'COMPLETED'::character varying])::text[])))
);


ALTER TABLE public.bulk_cargos OWNER TO port_admin;

--
-- Name: containers; Type: TABLE; Schema: public; Owner: port_admin
--

CREATE TABLE public.containers (
    id uuid DEFAULT public.uuid_generate_v4() NOT NULL,
    manifest_id uuid NOT NULL,
    container_number character varying(20) NOT NULL,
    size_type character varying(10),
    weight_tons numeric(8,2) NOT NULL,
    zone_id integer,
    grid_location character varying(50),
    status character varying(25) DEFAULT 'ON_VESSEL'::character varying,
    gated_in_at timestamp without time zone,
    gated_out_at timestamp without time zone,
    CONSTRAINT containers_size_type_check CHECK (((size_type)::text = ANY ((ARRAY['20FT'::character varying, '40FT'::character varying, '40HC'::character varying, 'REEFER'::character varying])::text[]))),
    CONSTRAINT containers_status_check CHECK (((status)::text = ANY ((ARRAY['ON_VESSEL'::character varying, 'IN_YARD'::character varying, 'READY_FOR_GATE'::character varying, 'GATED_OUT'::character varying])::text[])))
);


ALTER TABLE public.containers OWNER TO port_admin;

--
-- Name: equipment; Type: TABLE; Schema: public; Owner: port_admin
--

CREATE TABLE public.equipment (
    id integer NOT NULL,
    code character varying(30) NOT NULL,
    name_ar character varying(100) NOT NULL,
    equipment_type character varying(30),
    hourly_rate numeric(10,2) NOT NULL,
    total_operating_hours numeric(10,2) DEFAULT 0,
    maintenance_interval_hours numeric(10,2) DEFAULT 500,
    status character varying(20) DEFAULT 'ACTIVE'::character varying,
    CONSTRAINT equipment_equipment_type_check CHECK (((equipment_type)::text = ANY ((ARRAY['CRANE'::character varying, 'FORKLIFT'::character varying, 'INTERNAL_TRUCK'::character varying])::text[]))),
    CONSTRAINT equipment_status_check CHECK (((status)::text = ANY ((ARRAY['ACTIVE'::character varying, 'IN_USE'::character varying, 'MAINTENANCE'::character varying])::text[])))
);


ALTER TABLE public.equipment OWNER TO port_admin;

--
-- Name: equipment_id_seq; Type: SEQUENCE; Schema: public; Owner: port_admin
--

CREATE SEQUENCE public.equipment_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.equipment_id_seq OWNER TO port_admin;

--
-- Name: equipment_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: port_admin
--

ALTER SEQUENCE public.equipment_id_seq OWNED BY public.equipment.id;


--
-- Name: equipment_logs; Type: TABLE; Schema: public; Owner: port_admin
--

CREATE TABLE public.equipment_logs (
    id integer NOT NULL,
    equipment_id integer NOT NULL,
    manifest_id uuid NOT NULL,
    hours_worked numeric(6,2) NOT NULL,
    logged_by uuid,
    logged_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP
);


ALTER TABLE public.equipment_logs OWNER TO port_admin;

--
-- Name: equipment_logs_id_seq; Type: SEQUENCE; Schema: public; Owner: port_admin
--

CREATE SEQUENCE public.equipment_logs_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.equipment_logs_id_seq OWNER TO port_admin;

--
-- Name: equipment_logs_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: port_admin
--

ALTER SEQUENCE public.equipment_logs_id_seq OWNED BY public.equipment_logs.id;


--
-- Name: gate_passes; Type: TABLE; Schema: public; Owner: port_admin
--

CREATE TABLE public.gate_passes (
    id uuid DEFAULT public.uuid_generate_v4() NOT NULL,
    pass_number character varying(50) NOT NULL,
    qr_token uuid DEFAULT public.uuid_generate_v4(),
    template_id integer NOT NULL,
    manifest_id uuid,
    container_id uuid,
    truck_plate character varying(30) NOT NULL,
    driver_name character varying(150) NOT NULL,
    driver_national_id character varying(30) NOT NULL,
    status character varying(20) DEFAULT 'ISSUED'::character varying,
    entered_at timestamp without time zone,
    exited_at timestamp without time zone,
    issued_by uuid,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT gate_passes_status_check CHECK (((status)::text = ANY ((ARRAY['ISSUED'::character varying, 'ENTERED'::character varying, 'EXITED'::character varying, 'REVOKED'::character varying])::text[])))
);


ALTER TABLE public.gate_passes OWNER TO port_admin;

--
-- Name: invoice_items; Type: TABLE; Schema: public; Owner: port_admin
--

CREATE TABLE public.invoice_items (
    id integer NOT NULL,
    invoice_id uuid,
    description_ar character varying(200) NOT NULL,
    quantity numeric(12,3) NOT NULL,
    unit_price numeric(12,2) NOT NULL,
    total_price numeric(14,2) NOT NULL
);


ALTER TABLE public.invoice_items OWNER TO port_admin;

--
-- Name: invoice_items_id_seq; Type: SEQUENCE; Schema: public; Owner: port_admin
--

CREATE SEQUENCE public.invoice_items_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.invoice_items_id_seq OWNER TO port_admin;

--
-- Name: invoice_items_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: port_admin
--

ALTER SEQUENCE public.invoice_items_id_seq OWNED BY public.invoice_items.id;


--
-- Name: invoices; Type: TABLE; Schema: public; Owner: port_admin
--

CREATE TABLE public.invoices (
    id uuid DEFAULT public.uuid_generate_v4() NOT NULL,
    invoice_number character varying(50) NOT NULL,
    manifest_id uuid NOT NULL,
    subtotal numeric(14,2) NOT NULL,
    tax_amount numeric(14,2) DEFAULT 0,
    total_amount numeric(14,2) NOT NULL,
    payment_status character varying(20) DEFAULT 'UNPAID'::character varying,
    paid_at timestamp without time zone,
    issued_by uuid,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT invoices_payment_status_check CHECK (((payment_status)::text = ANY ((ARRAY['UNPAID'::character varying, 'PAID'::character varying, 'CANCELLED'::character varying])::text[])))
);


ALTER TABLE public.invoices OWNER TO port_admin;

--
-- Name: manifests; Type: TABLE; Schema: public; Owner: port_admin
--

CREATE TABLE public.manifests (
    id uuid DEFAULT public.uuid_generate_v4() NOT NULL,
    bl_number character varying(50) NOT NULL,
    voyage_id uuid NOT NULL,
    consignee_name character varying(200) NOT NULL,
    cargo_category character varying(20),
    customs_status character varying(20) DEFAULT 'PENDING'::character varying,
    customs_cleared_by uuid,
    customs_cleared_at timestamp without time zone,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT manifests_cargo_category_check CHECK (((cargo_category)::text = ANY ((ARRAY['CONTAINER'::character varying, 'BULK_GENERAL'::character varying])::text[]))),
    CONSTRAINT manifests_customs_status_check CHECK (((customs_status)::text = ANY ((ARRAY['PENDING'::character varying, 'INSPECTING'::character varying, 'CLEARED'::character varying, 'HOLD'::character varying])::text[])))
);


ALTER TABLE public.manifests OWNER TO port_admin;

--
-- Name: pass_templates; Type: TABLE; Schema: public; Owner: port_admin
--

CREATE TABLE public.pass_templates (
    id integer NOT NULL,
    code character varying(50) NOT NULL,
    title_ar character varying(100) NOT NULL,
    requires_customs_clearance boolean DEFAULT true,
    requires_payment boolean DEFAULT true,
    is_active boolean DEFAULT true,
    custom_fields jsonb
);


ALTER TABLE public.pass_templates OWNER TO port_admin;

--
-- Name: pass_templates_id_seq; Type: SEQUENCE; Schema: public; Owner: port_admin
--

CREATE SEQUENCE public.pass_templates_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.pass_templates_id_seq OWNER TO port_admin;

--
-- Name: pass_templates_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: port_admin
--

ALTER SEQUENCE public.pass_templates_id_seq OWNED BY public.pass_templates.id;


--
-- Name: roles; Type: TABLE; Schema: public; Owner: port_admin
--

CREATE TABLE public.roles (
    id integer NOT NULL,
    code character varying(50) NOT NULL,
    name_ar character varying(100) NOT NULL
);


ALTER TABLE public.roles OWNER TO port_admin;

--
-- Name: roles_id_seq; Type: SEQUENCE; Schema: public; Owner: port_admin
--

CREATE SEQUENCE public.roles_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.roles_id_seq OWNER TO port_admin;

--
-- Name: roles_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: port_admin
--

ALTER SEQUENCE public.roles_id_seq OWNED BY public.roles.id;


--
-- Name: storage_zones; Type: TABLE; Schema: public; Owner: port_admin
--

CREATE TABLE public.storage_zones (
    id integer NOT NULL,
    code character varying(30) NOT NULL,
    name_ar character varying(100) NOT NULL,
    zone_type character varying(20),
    total_area_sqm numeric(12,2) NOT NULL,
    used_area_sqm numeric(12,2) DEFAULT 0,
    CONSTRAINT storage_zones_zone_type_check CHECK (((zone_type)::text = ANY ((ARRAY['CONTAINER_YARD'::character varying, 'WAREHOUSE'::character varying, 'SILO'::character varying])::text[])))
);


ALTER TABLE public.storage_zones OWNER TO port_admin;

--
-- Name: storage_zones_id_seq; Type: SEQUENCE; Schema: public; Owner: port_admin
--

CREATE SEQUENCE public.storage_zones_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.storage_zones_id_seq OWNER TO port_admin;

--
-- Name: storage_zones_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: port_admin
--

ALTER SEQUENCE public.storage_zones_id_seq OWNED BY public.storage_zones.id;


--
-- Name: tariff_rates; Type: TABLE; Schema: public; Owner: port_admin
--

CREATE TABLE public.tariff_rates (
    id integer NOT NULL,
    service_code character varying(50) NOT NULL,
    description_ar character varying(150) NOT NULL,
    unit_type character varying(20),
    rate_amount numeric(12,2) NOT NULL,
    free_grace_days integer DEFAULT 5,
    overdue_multiplier numeric(4,2) DEFAULT 1.50,
    CONSTRAINT tariff_rates_unit_type_check CHECK (((unit_type)::text = ANY ((ARRAY['UNIT'::character varying, 'TON'::character varying, 'SQM'::character varying, 'HOUR'::character varying])::text[])))
);


ALTER TABLE public.tariff_rates OWNER TO port_admin;

--
-- Name: tariff_rates_id_seq; Type: SEQUENCE; Schema: public; Owner: port_admin
--

CREATE SEQUENCE public.tariff_rates_id_seq
    AS integer
    START WITH 1
    INCREMENT BY 1
    NO MINVALUE
    NO MAXVALUE
    CACHE 1;


ALTER SEQUENCE public.tariff_rates_id_seq OWNER TO port_admin;

--
-- Name: tariff_rates_id_seq; Type: SEQUENCE OWNED BY; Schema: public; Owner: port_admin
--

ALTER SEQUENCE public.tariff_rates_id_seq OWNED BY public.tariff_rates.id;


--
-- Name: users; Type: TABLE; Schema: public; Owner: port_admin
--

CREATE TABLE public.users (
    id uuid DEFAULT public.uuid_generate_v4() NOT NULL,
    username character varying(50) NOT NULL,
    password_hash text NOT NULL,
    full_name character varying(150) NOT NULL,
    role_id integer NOT NULL,
    is_active boolean DEFAULT true,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP
);


ALTER TABLE public.users OWNER TO port_admin;

--
-- Name: vessels; Type: TABLE; Schema: public; Owner: port_admin
--

CREATE TABLE public.vessels (
    id uuid DEFAULT public.uuid_generate_v4() NOT NULL,
    imo_number character varying(20) NOT NULL,
    name character varying(150) NOT NULL,
    flag_country character varying(100),
    length_meters numeric(6,2) NOT NULL,
    draft_meters numeric(5,2) NOT NULL,
    gross_tonnage numeric(12,2) NOT NULL
);


ALTER TABLE public.vessels OWNER TO port_admin;

--
-- Name: voyages; Type: TABLE; Schema: public; Owner: port_admin
--

CREATE TABLE public.voyages (
    id uuid DEFAULT public.uuid_generate_v4() NOT NULL,
    voyage_number character varying(50) NOT NULL,
    vessel_id uuid NOT NULL,
    berth_id integer,
    eta timestamp without time zone NOT NULL,
    ata timestamp without time zone,
    atd timestamp without time zone,
    pilotage_used boolean DEFAULT true,
    towage_count integer DEFAULT 0,
    status character varying(30) DEFAULT 'SCHEDULED'::character varying,
    CONSTRAINT voyages_status_check CHECK (((status)::text = ANY ((ARRAY['SCHEDULED'::character varying, 'BERTHED'::character varying, 'DEPARTED'::character varying])::text[])))
);


ALTER TABLE public.voyages OWNER TO port_admin;

--
-- Name: weighbridge_tickets; Type: TABLE; Schema: public; Owner: port_admin
--

CREATE TABLE public.weighbridge_tickets (
    id uuid DEFAULT public.uuid_generate_v4() NOT NULL,
    ticket_number character varying(50) NOT NULL,
    gate_pass_id uuid NOT NULL,
    bulk_cargo_id uuid NOT NULL,
    tare_weight_tons numeric(10,3) NOT NULL,
    gross_weight_tons numeric(10,3) NOT NULL,
    net_weight_tons numeric(10,3) GENERATED ALWAYS AS ((gross_weight_tons - tare_weight_tons)) STORED,
    entry_mode character varying(15),
    manual_receipt_ref character varying(50),
    recorded_by uuid NOT NULL,
    created_at timestamp without time zone DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT weighbridge_tickets_entry_mode_check CHECK (((entry_mode)::text = ANY ((ARRAY['AUTO_SCALE'::character varying, 'MANUAL'::character varying])::text[])))
);


ALTER TABLE public.weighbridge_tickets OWNER TO port_admin;

--
-- Name: audit_logs id; Type: DEFAULT; Schema: public; Owner: port_admin
--

ALTER TABLE ONLY public.audit_logs ALTER COLUMN id SET DEFAULT nextval('public.audit_logs_id_seq'::regclass);


--
-- Name: berths id; Type: DEFAULT; Schema: public; Owner: port_admin
--

ALTER TABLE ONLY public.berths ALTER COLUMN id SET DEFAULT nextval('public.berths_id_seq'::regclass);


--
-- Name: equipment id; Type: DEFAULT; Schema: public; Owner: port_admin
--

ALTER TABLE ONLY public.equipment ALTER COLUMN id SET DEFAULT nextval('public.equipment_id_seq'::regclass);


--
-- Name: equipment_logs id; Type: DEFAULT; Schema: public; Owner: port_admin
--

ALTER TABLE ONLY public.equipment_logs ALTER COLUMN id SET DEFAULT nextval('public.equipment_logs_id_seq'::regclass);


--
-- Name: invoice_items id; Type: DEFAULT; Schema: public; Owner: port_admin
--

ALTER TABLE ONLY public.invoice_items ALTER COLUMN id SET DEFAULT nextval('public.invoice_items_id_seq'::regclass);


--
-- Name: pass_templates id; Type: DEFAULT; Schema: public; Owner: port_admin
--

ALTER TABLE ONLY public.pass_templates ALTER COLUMN id SET DEFAULT nextval('public.pass_templates_id_seq'::regclass);


--
-- Name: roles id; Type: DEFAULT; Schema: public; Owner: port_admin
--

ALTER TABLE ONLY public.roles ALTER COLUMN id SET DEFAULT nextval('public.roles_id_seq'::regclass);


--
-- Name: storage_zones id; Type: DEFAULT; Schema: public; Owner: port_admin
--

ALTER TABLE ONLY public.storage_zones ALTER COLUMN id SET DEFAULT nextval('public.storage_zones_id_seq'::regclass);


--
-- Name: tariff_rates id; Type: DEFAULT; Schema: public; Owner: port_admin
--

ALTER TABLE ONLY public.tariff_rates ALTER COLUMN id SET DEFAULT nextval('public.tariff_rates_id_seq'::regclass);


--
-- Data for Name: audit_logs; Type: TABLE DATA; Schema: public; Owner: port_admin
--

COPY public.audit_logs (id, user_id, action, table_name, record_id, old_values, new_values, ip_address, created_at) FROM stdin;
\.


--
-- Data for Name: berths; Type: TABLE DATA; Schema: public; Owner: port_admin
--

COPY public.berths (id, berth_number, max_length_meters, max_draft_meters, status) FROM stdin;
\.


--
-- Data for Name: bulk_cargos; Type: TABLE DATA; Schema: public; Owner: port_admin
--

COPY public.bulk_cargos (id, manifest_id, description_ar, zone_id, initial_weight_tons, remaining_weight_tons, occupied_area_sqm, status, stored_at) FROM stdin;
\.


--
-- Data for Name: containers; Type: TABLE DATA; Schema: public; Owner: port_admin
--

COPY public.containers (id, manifest_id, container_number, size_type, weight_tons, zone_id, grid_location, status, gated_in_at, gated_out_at) FROM stdin;
\.


--
-- Data for Name: equipment; Type: TABLE DATA; Schema: public; Owner: port_admin
--

COPY public.equipment (id, code, name_ar, equipment_type, hourly_rate, total_operating_hours, maintenance_interval_hours, status) FROM stdin;
\.


--
-- Data for Name: equipment_logs; Type: TABLE DATA; Schema: public; Owner: port_admin
--

COPY public.equipment_logs (id, equipment_id, manifest_id, hours_worked, logged_by, logged_at) FROM stdin;
\.


--
-- Data for Name: gate_passes; Type: TABLE DATA; Schema: public; Owner: port_admin
--

COPY public.gate_passes (id, pass_number, qr_token, template_id, manifest_id, container_id, truck_plate, driver_name, driver_national_id, status, entered_at, exited_at, issued_by, created_at) FROM stdin;
\.


--
-- Data for Name: invoice_items; Type: TABLE DATA; Schema: public; Owner: port_admin
--

COPY public.invoice_items (id, invoice_id, description_ar, quantity, unit_price, total_price) FROM stdin;
\.


--
-- Data for Name: invoices; Type: TABLE DATA; Schema: public; Owner: port_admin
--

COPY public.invoices (id, invoice_number, manifest_id, subtotal, tax_amount, total_amount, payment_status, paid_at, issued_by, created_at) FROM stdin;
\.


--
-- Data for Name: manifests; Type: TABLE DATA; Schema: public; Owner: port_admin
--

COPY public.manifests (id, bl_number, voyage_id, consignee_name, cargo_category, customs_status, customs_cleared_by, customs_cleared_at, created_at) FROM stdin;
\.


--
-- Data for Name: pass_templates; Type: TABLE DATA; Schema: public; Owner: port_admin
--

COPY public.pass_templates (id, code, title_ar, requires_customs_clearance, requires_payment, is_active, custom_fields) FROM stdin;
1	TRUCK_CARGO_EXIT	تصريح خروج شاحنة بضائع	t	t	t	\N
2	TRUCK_EMPTY_ENTRY	تصريح دخول شاحنة فارغة للتحميل	t	f	t	\N
\.


--
-- Data for Name: roles; Type: TABLE DATA; Schema: public; Owner: port_admin
--

COPY public.roles (id, code, name_ar) FROM stdin;
1	SUPER_ADMIN	مدير النظام
2	MARINE_OPS	مدير العمليات البحرية / برج المراقبة
3	YARD_PLANNER	مراقب الساحة والمستودعات
4	CUSTOMS	موظف التخليص والجمارك
5	ACCOUNTANT	المحاسب المالي
6	GATE_SECURITY	موظف البوابة والأمن
\.


--
-- Data for Name: storage_zones; Type: TABLE DATA; Schema: public; Owner: port_admin
--

COPY public.storage_zones (id, code, name_ar, zone_type, total_area_sqm, used_area_sqm) FROM stdin;
\.


--
-- Data for Name: tariff_rates; Type: TABLE DATA; Schema: public; Owner: port_admin
--

COPY public.tariff_rates (id, service_code, description_ar, unit_type, rate_amount, free_grace_days, overdue_multiplier) FROM stdin;
\.


--
-- Data for Name: users; Type: TABLE DATA; Schema: public; Owner: port_admin
--

COPY public.users (id, username, password_hash, full_name, role_id, is_active, created_at) FROM stdin;
297a81cf-f690-4b15-9056-7093f071a69b	admin	$2a$10$93YP1NThmV4PhMdON.HZHOfL0F1uyF5kyVziCTen307k7vcbAs.OW	المدير العام للميناء	1	t	2026-11-22 20:56:57.375177
\.


--
-- Data for Name: vessels; Type: TABLE DATA; Schema: public; Owner: port_admin
--

COPY public.vessels (id, imo_number, name, flag_country, length_meters, draft_meters, gross_tonnage) FROM stdin;
\.


--
-- Data for Name: voyages; Type: TABLE DATA; Schema: public; Owner: port_admin
--

COPY public.voyages (id, voyage_number, vessel_id, berth_id, eta, ata, atd, pilotage_used, towage_count, status) FROM stdin;
\.


--
-- Data for Name: weighbridge_tickets; Type: TABLE DATA; Schema: public; Owner: port_admin
--

COPY public.weighbridge_tickets (id, ticket_number, gate_pass_id, bulk_cargo_id, tare_weight_tons, gross_weight_tons, entry_mode, manual_receipt_ref, recorded_by, created_at) FROM stdin;
\.


--
-- Name: audit_logs_id_seq; Type: SEQUENCE SET; Schema: public; Owner: port_admin
--

SELECT pg_catalog.setval('public.audit_logs_id_seq', 1, false);


--
-- Name: berths_id_seq; Type: SEQUENCE SET; Schema: public; Owner: port_admin
--

SELECT pg_catalog.setval('public.berths_id_seq', 1, false);


--
-- Name: equipment_id_seq; Type: SEQUENCE SET; Schema: public; Owner: port_admin
--

SELECT pg_catalog.setval('public.equipment_id_seq', 1, false);


--
-- Name: equipment_logs_id_seq; Type: SEQUENCE SET; Schema: public; Owner: port_admin
--

SELECT pg_catalog.setval('public.equipment_logs_id_seq', 1, false);


--
-- Name: invoice_items_id_seq; Type: SEQUENCE SET; Schema: public; Owner: port_admin
--

SELECT pg_catalog.setval('public.invoice_items_id_seq', 1, false);


--
-- Name: pass_templates_id_seq; Type: SEQUENCE SET; Schema: public; Owner: port_admin
--

SELECT pg_catalog.setval('public.pass_templates_id_seq', 2, true);


--
-- Name: roles_id_seq; Type: SEQUENCE SET; Schema: public; Owner: port_admin
--

SELECT pg_catalog.setval('public.roles_id_seq', 6, true);


--
-- Name: storage_zones_id_seq; Type: SEQUENCE SET; Schema: public; Owner: port_admin
--

SELECT pg_catalog.setval('public.storage_zones_id_seq', 1, false);


--
-- Name: tariff_rates_id_seq; Type: SEQUENCE SET; Schema: public; Owner: port_admin
--

SELECT pg_catalog.setval('public.tariff_rates_id_seq', 1, false);


--
-- Name: audit_logs audit_logs_pkey; Type: CONSTRAINT; Schema: public; Owner: port_admin
--

ALTER TABLE ONLY public.audit_logs
    ADD CONSTRAINT audit_logs_pkey PRIMARY KEY (id);


--
-- Name: berths berths_berth_number_key; Type: CONSTRAINT; Schema: public; Owner: port_admin
--

ALTER TABLE ONLY public.berths
    ADD CONSTRAINT berths_berth_number_key UNIQUE (berth_number);


--
-- Name: berths berths_pkey; Type: CONSTRAINT; Schema: public; Owner: port_admin
--

ALTER TABLE ONLY public.berths
    ADD CONSTRAINT berths_pkey PRIMARY KEY (id);


--
-- Name: bulk_cargos bulk_cargos_pkey; Type: CONSTRAINT; Schema: public; Owner: port_admin
--

ALTER TABLE ONLY public.bulk_cargos
    ADD CONSTRAINT bulk_cargos_pkey PRIMARY KEY (id);


--
-- Name: containers containers_container_number_key; Type: CONSTRAINT; Schema: public; Owner: port_admin
--

ALTER TABLE ONLY public.containers
    ADD CONSTRAINT containers_container_number_key UNIQUE (container_number);


--
-- Name: containers containers_pkey; Type: CONSTRAINT; Schema: public; Owner: port_admin
--

ALTER TABLE ONLY public.containers
    ADD CONSTRAINT containers_pkey PRIMARY KEY (id);


--
-- Name: equipment equipment_code_key; Type: CONSTRAINT; Schema: public; Owner: port_admin
--

ALTER TABLE ONLY public.equipment
    ADD CONSTRAINT equipment_code_key UNIQUE (code);


--
-- Name: equipment_logs equipment_logs_pkey; Type: CONSTRAINT; Schema: public; Owner: port_admin
--

ALTER TABLE ONLY public.equipment_logs
    ADD CONSTRAINT equipment_logs_pkey PRIMARY KEY (id);


--
-- Name: equipment equipment_pkey; Type: CONSTRAINT; Schema: public; Owner: port_admin
--

ALTER TABLE ONLY public.equipment
    ADD CONSTRAINT equipment_pkey PRIMARY KEY (id);


--
-- Name: gate_passes gate_passes_pass_number_key; Type: CONSTRAINT; Schema: public; Owner: port_admin
--

ALTER TABLE ONLY public.gate_passes
    ADD CONSTRAINT gate_passes_pass_number_key UNIQUE (pass_number);


--
-- Name: gate_passes gate_passes_pkey; Type: CONSTRAINT; Schema: public; Owner: port_admin
--

ALTER TABLE ONLY public.gate_passes
    ADD CONSTRAINT gate_passes_pkey PRIMARY KEY (id);


--
-- Name: gate_passes gate_passes_qr_token_key; Type: CONSTRAINT; Schema: public; Owner: port_admin
--

ALTER TABLE ONLY public.gate_passes
    ADD CONSTRAINT gate_passes_qr_token_key UNIQUE (qr_token);


--
-- Name: invoice_items invoice_items_pkey; Type: CONSTRAINT; Schema: public; Owner: port_admin
--

ALTER TABLE ONLY public.invoice_items
    ADD CONSTRAINT invoice_items_pkey PRIMARY KEY (id);


--
-- Name: invoices invoices_invoice_number_key; Type: CONSTRAINT; Schema: public; Owner: port_admin
--

ALTER TABLE ONLY public.invoices
    ADD CONSTRAINT invoices_invoice_number_key UNIQUE (invoice_number);


--
-- Name: invoices invoices_pkey; Type: CONSTRAINT; Schema: public; Owner: port_admin
--

ALTER TABLE ONLY public.invoices
    ADD CONSTRAINT invoices_pkey PRIMARY KEY (id);


--
-- Name: manifests manifests_bl_number_key; Type: CONSTRAINT; Schema: public; Owner: port_admin
--

ALTER TABLE ONLY public.manifests
    ADD CONSTRAINT manifests_bl_number_key UNIQUE (bl_number);


--
-- Name: manifests manifests_pkey; Type: CONSTRAINT; Schema: public; Owner: port_admin
--

ALTER TABLE ONLY public.manifests
    ADD CONSTRAINT manifests_pkey PRIMARY KEY (id);


--
-- Name: pass_templates pass_templates_code_key; Type: CONSTRAINT; Schema: public; Owner: port_admin
--

ALTER TABLE ONLY public.pass_templates
    ADD CONSTRAINT pass_templates_code_key UNIQUE (code);


--
-- Name: pass_templates pass_templates_pkey; Type: CONSTRAINT; Schema: public; Owner: port_admin
--

ALTER TABLE ONLY public.pass_templates
    ADD CONSTRAINT pass_templates_pkey PRIMARY KEY (id);


--
-- Name: roles roles_code_key; Type: CONSTRAINT; Schema: public; Owner: port_admin
--

ALTER TABLE ONLY public.roles
    ADD CONSTRAINT roles_code_key UNIQUE (code);


--
-- Name: roles roles_pkey; Type: CONSTRAINT; Schema: public; Owner: port_admin
--

ALTER TABLE ONLY public.roles
    ADD CONSTRAINT roles_pkey PRIMARY KEY (id);


--
-- Name: storage_zones storage_zones_code_key; Type: CONSTRAINT; Schema: public; Owner: port_admin
--

ALTER TABLE ONLY public.storage_zones
    ADD CONSTRAINT storage_zones_code_key UNIQUE (code);


--
-- Name: storage_zones storage_zones_pkey; Type: CONSTRAINT; Schema: public; Owner: port_admin
--

ALTER TABLE ONLY public.storage_zones
    ADD CONSTRAINT storage_zones_pkey PRIMARY KEY (id);


--
-- Name: tariff_rates tariff_rates_pkey; Type: CONSTRAINT; Schema: public; Owner: port_admin
--

ALTER TABLE ONLY public.tariff_rates
    ADD CONSTRAINT tariff_rates_pkey PRIMARY KEY (id);


--
-- Name: tariff_rates tariff_rates_service_code_key; Type: CONSTRAINT; Schema: public; Owner: port_admin
--

ALTER TABLE ONLY public.tariff_rates
    ADD CONSTRAINT tariff_rates_service_code_key UNIQUE (service_code);


--
-- Name: users users_pkey; Type: CONSTRAINT; Schema: public; Owner: port_admin
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_pkey PRIMARY KEY (id);


--
-- Name: users users_username_key; Type: CONSTRAINT; Schema: public; Owner: port_admin
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_username_key UNIQUE (username);


--
-- Name: vessels vessels_imo_number_key; Type: CONSTRAINT; Schema: public; Owner: port_admin
--

ALTER TABLE ONLY public.vessels
    ADD CONSTRAINT vessels_imo_number_key UNIQUE (imo_number);


--
-- Name: vessels vessels_pkey; Type: CONSTRAINT; Schema: public; Owner: port_admin
--

ALTER TABLE ONLY public.vessels
    ADD CONSTRAINT vessels_pkey PRIMARY KEY (id);


--
-- Name: voyages voyages_pkey; Type: CONSTRAINT; Schema: public; Owner: port_admin
--

ALTER TABLE ONLY public.voyages
    ADD CONSTRAINT voyages_pkey PRIMARY KEY (id);


--
-- Name: weighbridge_tickets weighbridge_tickets_pkey; Type: CONSTRAINT; Schema: public; Owner: port_admin
--

ALTER TABLE ONLY public.weighbridge_tickets
    ADD CONSTRAINT weighbridge_tickets_pkey PRIMARY KEY (id);


--
-- Name: weighbridge_tickets weighbridge_tickets_ticket_number_key; Type: CONSTRAINT; Schema: public; Owner: port_admin
--

ALTER TABLE ONLY public.weighbridge_tickets
    ADD CONSTRAINT weighbridge_tickets_ticket_number_key UNIQUE (ticket_number);


--
-- Name: audit_logs audit_logs_user_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: port_admin
--

ALTER TABLE ONLY public.audit_logs
    ADD CONSTRAINT audit_logs_user_id_fkey FOREIGN KEY (user_id) REFERENCES public.users(id);


--
-- Name: bulk_cargos bulk_cargos_manifest_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: port_admin
--

ALTER TABLE ONLY public.bulk_cargos
    ADD CONSTRAINT bulk_cargos_manifest_id_fkey FOREIGN KEY (manifest_id) REFERENCES public.manifests(id);


--
-- Name: bulk_cargos bulk_cargos_zone_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: port_admin
--

ALTER TABLE ONLY public.bulk_cargos
    ADD CONSTRAINT bulk_cargos_zone_id_fkey FOREIGN KEY (zone_id) REFERENCES public.storage_zones(id);


--
-- Name: containers containers_manifest_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: port_admin
--

ALTER TABLE ONLY public.containers
    ADD CONSTRAINT containers_manifest_id_fkey FOREIGN KEY (manifest_id) REFERENCES public.manifests(id);


--
-- Name: containers containers_zone_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: port_admin
--

ALTER TABLE ONLY public.containers
    ADD CONSTRAINT containers_zone_id_fkey FOREIGN KEY (zone_id) REFERENCES public.storage_zones(id);


--
-- Name: equipment_logs equipment_logs_equipment_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: port_admin
--

ALTER TABLE ONLY public.equipment_logs
    ADD CONSTRAINT equipment_logs_equipment_id_fkey FOREIGN KEY (equipment_id) REFERENCES public.equipment(id);


--
-- Name: equipment_logs equipment_logs_logged_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: port_admin
--

ALTER TABLE ONLY public.equipment_logs
    ADD CONSTRAINT equipment_logs_logged_by_fkey FOREIGN KEY (logged_by) REFERENCES public.users(id);


--
-- Name: equipment_logs equipment_logs_manifest_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: port_admin
--

ALTER TABLE ONLY public.equipment_logs
    ADD CONSTRAINT equipment_logs_manifest_id_fkey FOREIGN KEY (manifest_id) REFERENCES public.manifests(id);


--
-- Name: gate_passes gate_passes_container_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: port_admin
--

ALTER TABLE ONLY public.gate_passes
    ADD CONSTRAINT gate_passes_container_id_fkey FOREIGN KEY (container_id) REFERENCES public.containers(id);


--
-- Name: gate_passes gate_passes_issued_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: port_admin
--

ALTER TABLE ONLY public.gate_passes
    ADD CONSTRAINT gate_passes_issued_by_fkey FOREIGN KEY (issued_by) REFERENCES public.users(id);


--
-- Name: gate_passes gate_passes_manifest_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: port_admin
--

ALTER TABLE ONLY public.gate_passes
    ADD CONSTRAINT gate_passes_manifest_id_fkey FOREIGN KEY (manifest_id) REFERENCES public.manifests(id);


--
-- Name: gate_passes gate_passes_template_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: port_admin
--

ALTER TABLE ONLY public.gate_passes
    ADD CONSTRAINT gate_passes_template_id_fkey FOREIGN KEY (template_id) REFERENCES public.pass_templates(id);


--
-- Name: invoice_items invoice_items_invoice_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: port_admin
--

ALTER TABLE ONLY public.invoice_items
    ADD CONSTRAINT invoice_items_invoice_id_fkey FOREIGN KEY (invoice_id) REFERENCES public.invoices(id) ON DELETE CASCADE;


--
-- Name: invoices invoices_issued_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: port_admin
--

ALTER TABLE ONLY public.invoices
    ADD CONSTRAINT invoices_issued_by_fkey FOREIGN KEY (issued_by) REFERENCES public.users(id);


--
-- Name: invoices invoices_manifest_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: port_admin
--

ALTER TABLE ONLY public.invoices
    ADD CONSTRAINT invoices_manifest_id_fkey FOREIGN KEY (manifest_id) REFERENCES public.manifests(id);


--
-- Name: manifests manifests_customs_cleared_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: port_admin
--

ALTER TABLE ONLY public.manifests
    ADD CONSTRAINT manifests_customs_cleared_by_fkey FOREIGN KEY (customs_cleared_by) REFERENCES public.users(id);


--
-- Name: manifests manifests_voyage_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: port_admin
--

ALTER TABLE ONLY public.manifests
    ADD CONSTRAINT manifests_voyage_id_fkey FOREIGN KEY (voyage_id) REFERENCES public.voyages(id);


--
-- Name: users users_role_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: port_admin
--

ALTER TABLE ONLY public.users
    ADD CONSTRAINT users_role_id_fkey FOREIGN KEY (role_id) REFERENCES public.roles(id);


--
-- Name: voyages voyages_berth_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: port_admin
--

ALTER TABLE ONLY public.voyages
    ADD CONSTRAINT voyages_berth_id_fkey FOREIGN KEY (berth_id) REFERENCES public.berths(id);


--
-- Name: voyages voyages_vessel_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: port_admin
--

ALTER TABLE ONLY public.voyages
    ADD CONSTRAINT voyages_vessel_id_fkey FOREIGN KEY (vessel_id) REFERENCES public.vessels(id);


--
-- Name: weighbridge_tickets weighbridge_tickets_bulk_cargo_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: port_admin
--

ALTER TABLE ONLY public.weighbridge_tickets
    ADD CONSTRAINT weighbridge_tickets_bulk_cargo_id_fkey FOREIGN KEY (bulk_cargo_id) REFERENCES public.bulk_cargos(id);


--
-- Name: weighbridge_tickets weighbridge_tickets_gate_pass_id_fkey; Type: FK CONSTRAINT; Schema: public; Owner: port_admin
--

ALTER TABLE ONLY public.weighbridge_tickets
    ADD CONSTRAINT weighbridge_tickets_gate_pass_id_fkey FOREIGN KEY (gate_pass_id) REFERENCES public.gate_passes(id);


--
-- Name: weighbridge_tickets weighbridge_tickets_recorded_by_fkey; Type: FK CONSTRAINT; Schema: public; Owner: port_admin
--

ALTER TABLE ONLY public.weighbridge_tickets
    ADD CONSTRAINT weighbridge_tickets_recorded_by_fkey FOREIGN KEY (recorded_by) REFERENCES public.users(id);


--
-- PostgreSQL database dump complete
--

\unrestrict bl4ESLRIDSvREu2UAtCGge2ic1sZVR99sBEjigKfsig44M04uundpgAkOLeV2Wa

