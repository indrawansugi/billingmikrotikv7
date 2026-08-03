import { PGlite } from '@electric-sql/pglite';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));

const dbPath = process.env.DB_PATH || join(__dirname, '..', 'data', 'ispbilling');

let db = null;

export async function getDb() {
  if (db) return db;
  db = new PGlite(dbPath);
  await initSchema(db);
  return db;
}

async function initSchema(db) {
  await db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
      email TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      full_name TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'admin' CHECK (role IN ('admin','operator','technician','collector')),
      phone TEXT,
      is_active BOOLEAN NOT NULL DEFAULT true,
      created_at TIMESTAMPTZ DEFAULT now(),
      updated_at TIMESTAMPTZ DEFAULT now()
    );

    CREATE TABLE IF NOT EXISTS packages (
      id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
      name TEXT NOT NULL,
      description TEXT,
      speed_up INTEGER NOT NULL DEFAULT 10,
      speed_down INTEGER NOT NULL DEFAULT 10,
      price NUMERIC(12,2) NOT NULL DEFAULT 0,
      type TEXT NOT NULL DEFAULT 'pppoe' CHECK (type IN ('pppoe','hotspot')),
      is_active BOOLEAN NOT NULL DEFAULT true,
      created_at TIMESTAMPTZ DEFAULT now()
    );

    CREATE TABLE IF NOT EXISTS mikrotik_routers (
      id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
      name TEXT NOT NULL,
      host TEXT NOT NULL,
      api_port INTEGER NOT NULL DEFAULT 8728,
      username TEXT NOT NULL DEFAULT 'admin',
      password TEXT NOT NULL,
      use_ssl BOOLEAN NOT NULL DEFAULT false,
      ros_version TEXT,
      is_active BOOLEAN NOT NULL DEFAULT true,
      last_seen TIMESTAMPTZ,
      created_at TIMESTAMPTZ DEFAULT now(),
      updated_at TIMESTAMPTZ DEFAULT now()
    );

    CREATE TABLE IF NOT EXISTS customers (
      id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
      customer_code TEXT NOT NULL,
      name TEXT NOT NULL,
      phone TEXT,
      email TEXT,
      address TEXT,
      latitude DOUBLE PRECISION,
      longitude DOUBLE PRECISION,
      package_id TEXT REFERENCES packages(id) ON DELETE SET NULL,
      router_id TEXT REFERENCES mikrotik_routers(id) ON DELETE SET NULL,
      pppoe_username TEXT,
      pppoe_password TEXT,
      service_type TEXT NOT NULL DEFAULT 'pppoe' CHECK (service_type IN ('pppoe','hotspot')),
      status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','suspended','isolir','offline','online')),
      odp_port_id TEXT,
      ont_id TEXT,
      install_date DATE,
      billing_day INTEGER NOT NULL DEFAULT 1,
      notes TEXT,
      created_at TIMESTAMPTZ DEFAULT now(),
      updated_at TIMESTAMPTZ DEFAULT now()
    );

    CREATE TABLE IF NOT EXISTS invoices (
      id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
      invoice_number TEXT NOT NULL,
      customer_id TEXT NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
      package_id TEXT REFERENCES packages(id) ON DELETE SET NULL,
      period_month TEXT NOT NULL,
      amount NUMERIC(12,2) NOT NULL DEFAULT 0,
      paid_amount NUMERIC(12,2) NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'unpaid' CHECK (status IN ('unpaid','paid','partial','overdue','cancelled')),
      due_date DATE NOT NULL,
      paid_at TIMESTAMPTZ,
      notes TEXT,
      created_at TIMESTAMPTZ DEFAULT now(),
      updated_at TIMESTAMPTZ DEFAULT now()
    );

    CREATE TABLE IF NOT EXISTS payments (
      id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
      invoice_id TEXT NOT NULL REFERENCES invoices(id) ON DELETE CASCADE,
      customer_id TEXT NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
      amount NUMERIC(12,2) NOT NULL DEFAULT 0,
      method TEXT NOT NULL DEFAULT 'cash' CHECK (method IN ('cash','transfer','qris','other')),
      reference TEXT,
      paid_at TIMESTAMPTZ NOT NULL DEFAULT now(),
      notes TEXT,
      created_at TIMESTAMPTZ DEFAULT now()
    );

    CREATE TABLE IF NOT EXISTS olts (
      id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
      name TEXT NOT NULL,
      brand TEXT NOT NULL DEFAULT 'huawei',
      model TEXT,
      host TEXT,
      snmp_community TEXT DEFAULT 'public',
      ip_address TEXT,
      port_count INTEGER NOT NULL DEFAULT 4,
      latitude DOUBLE PRECISION,
      longitude DOUBLE PRECISION,
      location TEXT,
      is_active BOOLEAN NOT NULL DEFAULT true,
      created_at TIMESTAMPTZ DEFAULT now(),
      updated_at TIMESTAMPTZ DEFAULT now()
    );

    CREATE TABLE IF NOT EXISTS ont_devices (
      id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
      olt_id TEXT NOT NULL REFERENCES olts(id) ON DELETE CASCADE,
      olt_port INTEGER NOT NULL DEFAULT 1,
      ont_id TEXT NOT NULL,
      serial_number TEXT,
      customer_id TEXT REFERENCES customers(id) ON DELETE SET NULL,
      rx_power NUMERIC(6,2),
      tx_power NUMERIC(6,2),
      temperature NUMERIC(5,2),
      status TEXT NOT NULL DEFAULT 'online' CHECK (status IN ('online','offline','los','dying_gasp')),
      distance NUMERIC(8,2),
      last_seen TIMESTAMPTZ,
      created_at TIMESTAMPTZ DEFAULT now(),
      updated_at TIMESTAMPTZ DEFAULT now()
    );

    CREATE TABLE IF NOT EXISTS odp (
      id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
      odp_code TEXT NOT NULL,
      name TEXT NOT NULL,
      olt_id TEXT REFERENCES olts(id) ON DELETE SET NULL,
      olt_port INTEGER DEFAULT 1,
      latitude DOUBLE PRECISION,
      longitude DOUBLE PRECISION,
      location TEXT,
      port_count INTEGER NOT NULL DEFAULT 8,
      used_ports INTEGER NOT NULL DEFAULT 0,
      splitter_ratio TEXT NOT NULL DEFAULT '1:8',
      is_active BOOLEAN NOT NULL DEFAULT true,
      created_at TIMESTAMPTZ DEFAULT now(),
      updated_at TIMESTAMPTZ DEFAULT now()
    );

    CREATE TABLE IF NOT EXISTS odp_ports (
      id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
      odp_id TEXT NOT NULL REFERENCES odp(id) ON DELETE CASCADE,
      port_number INTEGER NOT NULL,
      customer_id TEXT REFERENCES customers(id) ON DELETE SET NULL,
      status TEXT NOT NULL DEFAULT 'available' CHECK (status IN ('available','used','dead')),
      rx_power NUMERIC(6,2),
      cable_length NUMERIC(8,2),
      notes TEXT,
      created_at TIMESTAMPTZ DEFAULT now(),
      updated_at TIMESTAMPTZ DEFAULT now()
    );

    CREATE TABLE IF NOT EXISTS cable_routes (
      id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
      name TEXT NOT NULL,
      from_type TEXT NOT NULL CHECK (from_type IN ('olt','odp','pop','customer')),
      from_id TEXT NOT NULL,
      to_type TEXT NOT NULL CHECK (to_type IN ('olt','odp','pop','customer')),
      to_id TEXT NOT NULL,
      cable_type TEXT NOT NULL DEFAULT 'fiber' CHECK (cable_type IN ('fiber','copper','wireless')),
      core_count INTEGER NOT NULL DEFAULT 4,
      length NUMERIC(10,2),
      attenuation NUMERIC(6,2),
      path JSONB,
      is_active BOOLEAN NOT NULL DEFAULT true,
      created_at TIMESTAMPTZ DEFAULT now(),
      updated_at TIMESTAMPTZ DEFAULT now()
    );

    CREATE TABLE IF NOT EXISTS assets (
      id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
      asset_code TEXT NOT NULL,
      name TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'other' CHECK (category IN ('router','olt','ont','fiber','splitter','closure','tool','vehicle','other')),
      brand TEXT,
      model TEXT,
      serial_number TEXT,
      quantity INTEGER NOT NULL DEFAULT 1,
      unit TEXT,
      purchase_price NUMERIC(12,2) DEFAULT 0,
      purchase_date DATE,
      location TEXT,
      assigned_to TEXT,
      condition TEXT NOT NULL DEFAULT 'good' CHECK (condition IN ('new','good','damaged','broken')),
      is_active BOOLEAN NOT NULL DEFAULT true,
      created_at TIMESTAMPTZ DEFAULT now(),
      updated_at TIMESTAMPTZ DEFAULT now()
    );

    CREATE TABLE IF NOT EXISTS alerts (
      id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
      type TEXT NOT NULL CHECK (type IN ('customer_offline','customer_online','high_attenuation','low_rx_power','router_down','invoice_overdue','ont_los','port_dead')),
      severity TEXT NOT NULL DEFAULT 'warning' CHECK (severity IN ('info','warning','critical')),
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      ref_type TEXT,
      ref_id TEXT,
      is_read BOOLEAN NOT NULL DEFAULT false,
      is_resolved BOOLEAN NOT NULL DEFAULT false,
      created_at TIMESTAMPTZ DEFAULT now(),
      resolved_at TIMESTAMPTZ
    );

    CREATE TABLE IF NOT EXISTS settings (
      id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
      key TEXT UNIQUE NOT NULL,
      value TEXT NOT NULL,
      category TEXT NOT NULL DEFAULT 'general',
      description TEXT,
      created_at TIMESTAMPTZ DEFAULT now(),
      updated_at TIMESTAMPTZ DEFAULT now()
    );

    CREATE TABLE IF NOT EXISTS ratio_configs (
      id TEXT PRIMARY KEY DEFAULT gen_random_uuid()::text,
      name TEXT NOT NULL,
      split_ratio TEXT NOT NULL,
      loss_db NUMERIC(6,2) NOT NULL DEFAULT 0,
      description TEXT,
      created_at TIMESTAMPTZ DEFAULT now()
    );

    CREATE INDEX IF NOT EXISTS idx_customers_status ON customers(status);
    CREATE INDEX IF NOT EXISTS idx_invoices_customer ON invoices(customer_id);
    CREATE INDEX IF NOT EXISTS idx_invoices_status ON invoices(status);
    CREATE INDEX IF NOT EXISTS idx_alerts_read ON alerts(is_read);
    CREATE INDEX IF NOT EXISTS idx_ont_olt ON ont_devices(olt_id);
  `);

  // Migrations for existing databases (safe to run repeatedly)
  const migrations = [
    `ALTER TABLE mikrotik_routers ADD COLUMN IF NOT EXISTS use_ssl BOOLEAN NOT NULL DEFAULT false`,
    `ALTER TABLE mikrotik_routers ADD COLUMN IF NOT EXISTS ros_version TEXT`,
  ];
  for (const sql of migrations) {
    try { await db.exec(sql); } catch { /* already exists */ }
  }
}

export async function query(sql, params = []) {
  const db = await getDb();
  const result = await db.query(sql, params);
  return result.rows || [];
}

export async function queryOne(sql, params = []) {
  const rows = await query(sql, params);
  return rows[0] || null;
}

export async function execute(sql, params = []) {
  const db = await getDb();
  await db.query(sql, params);
}
