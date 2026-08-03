import express from 'express';
import cors from 'cors';
import jwt from 'jsonwebtoken';
import bcrypt from 'bcryptjs';
import { query, queryOne, execute, getDb } from './db.js';
import { executeCommand, testConnection, getPppoeSecrets, getHotspotUsers, getPppoeActive, getHotspotActive, addPppoeSecret, disablePppoeSecret, enablePppoeSecret, removePppoeSecret } from './mikrotik.js';
import snmp from 'net-snmp';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { existsSync } from 'node:fs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const JWT_SECRET = process.env.JWT_SECRET || 'isp-billing-secret-key-change-in-production';
const PORT = process.env.PORT || 3124;

const app = express();
app.use(cors());
app.use(express.json());

// ===== AUTH MIDDLEWARE =====
function authMiddleware(req, res, next) {
  const token = req.headers.authorization?.replace('Bearer ', '');
  if (!token) return res.status(401).json({ error: 'No token' });
  try {
    req.user = jwt.verify(token, JWT_SECRET);
    next();
  } catch {
    res.status(401).json({ error: 'Invalid token' });
  }
}

// ===== AUTH ROUTES =====
app.post('/api/auth/register', async (req, res) => {
  try {
    const { email, password, fullName } = req.body;
    if (!email || !password || !fullName) return res.status(400).json({ error: 'Missing fields' });
    if (password.length < 6) return res.status(400).json({ error: 'Password min 6 characters' });

    const existing = await queryOne('SELECT id FROM users WHERE email = $1', [email]);
    if (existing) return res.status(400).json({ error: 'Email already registered' });

    const hash = bcrypt.hashSync(password, 10);
    const user = await queryOne(
      'INSERT INTO users (email, password_hash, full_name, role) VALUES ($1, $2, $3, $4) RETURNING id, email, full_name, role, phone, is_active, created_at',
      [email, hash, fullName, 'admin']
    );
    const token = jwt.sign({ id: user.id, email: user.email }, JWT_SECRET, { expiresIn: '7d' });
    res.json({ token, user });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post('/api/auth/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    const user = await queryOne('SELECT * FROM users WHERE email = $1 AND is_active = true', [email]);
    if (!user) return res.status(400).json({ error: 'Invalid credentials' });
    if (!bcrypt.compareSync(password, user.password_hash)) return res.status(400).json({ error: 'Invalid credentials' });
    const token = jwt.sign({ id: user.id, email: user.email }, JWT_SECRET, { expiresIn: '7d' });
    res.json({ token, user: { id: user.id, email: user.email, full_name: user.full_name, role: user.role, phone: user.phone, is_active: user.is_active, created_at: user.created_at } });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('/api/auth/me', authMiddleware, async (req, res) => {
  const user = await queryOne('SELECT id, email, full_name, role, phone, is_active, created_at FROM users WHERE id = $1', [req.user.id]);
  if (!user) return res.status(404).json({ error: 'User not found' });
  res.json(user);
});

app.put('/api/auth/profile', authMiddleware, async (req, res) => {
  const { full_name, phone } = req.body;
  const user = await queryOne(
    'UPDATE users SET full_name = $1, phone = $2, updated_at = now() WHERE id = $3 RETURNING id, email, full_name, role, phone, is_active, created_at',
    [full_name, phone || null, req.user.id]
  );
  res.json(user);
});

// ===== PACKAGES =====
app.get('/api/packages', authMiddleware, async (req, res) => {
  const rows = await query('SELECT * FROM packages ORDER BY price');
  res.json(rows);
});

app.post('/api/packages', authMiddleware, async (req, res) => {
  const { name, description, speed_up, speed_down, price, type, is_active } = req.body;
  const row = await queryOne(
    'INSERT INTO packages (name, description, speed_up, speed_down, price, type, is_active) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *',
    [name, description || null, speed_up || 10, speed_down || 10, price || 0, type || 'pppoe', is_active !== false]
  );
  res.json(row);
});

app.put('/api/packages/:id', authMiddleware, async (req, res) => {
  const { name, description, speed_up, speed_down, price, type, is_active } = req.body;
  const row = await queryOne(
    'UPDATE packages SET name=$1, description=$2, speed_up=$3, speed_down=$4, price=$5, type=$6, is_active=$7 WHERE id=$8 RETURNING *',
    [name, description || null, speed_up, speed_down, price, type, is_active, req.params.id]
  );
  res.json(row);
});

app.delete('/api/packages/:id', authMiddleware, async (req, res) => {
  await execute('DELETE FROM packages WHERE id = $1', [req.params.id]);
  res.json({ success: true });
});

// ===== ROUTERS =====
app.get('/api/routers', authMiddleware, async (req, res) => {
  const rows = await query('SELECT * FROM mikrotik_routers ORDER BY created_at DESC');
  res.json(rows);
});

app.post('/api/routers', authMiddleware, async (req, res) => {
  const { name, host, api_port, username, password, is_active, use_ssl } = req.body;
  const row = await queryOne(
    'INSERT INTO mikrotik_routers (name, host, api_port, username, password, is_active, use_ssl) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING *',
    [name, host, api_port || 8728, username || 'admin', password, is_active !== false, use_ssl === true]
  );
  res.json(row);
});

app.put('/api/routers/:id', authMiddleware, async (req, res) => {
  const { name, host, api_port, username, password, is_active, use_ssl } = req.body;
  const row = await queryOne(
    'UPDATE mikrotik_routers SET name=$1, host=$2, api_port=$3, username=$4, password=$5, is_active=$6, use_ssl=$7, updated_at=now() WHERE id=$8 RETURNING *',
    [name, host, api_port, username, password, is_active, use_ssl === true, req.params.id]
  );
  res.json(row);
});

app.delete('/api/routers/:id', authMiddleware, async (req, res) => {
  await execute('DELETE FROM mikrotik_routers WHERE id = $1', [req.params.id]);
  res.json({ success: true });
});

app.post('/api/routers/:id/test', authMiddleware, async (req, res) => {
  const router = await queryOne('SELECT * FROM mikrotik_routers WHERE id = $1', [req.params.id]);
  if (!router) return res.status(404).json({ error: 'Router not found' });
  const config = { host: router.host, api_port: router.api_port, username: router.username, password: router.password, use_ssl: router.use_ssl };
  const result = await testConnection(config);
  if (result.success) {
    await execute('UPDATE mikrotik_routers SET last_seen = now(), ros_version = $2 WHERE id = $1', [req.params.id, result.version || null]);
  }
  res.json(result);
});

// ===== CUSTOMERS =====
app.get('/api/customers', authMiddleware, async (req, res) => {
  const rows = await query(`
    SELECT c.*, p.name as package_name, p.price as package_price, p.speed_up as package_speed_up, p.speed_down as package_speed_down,
           r.name as router_name
    FROM customers c
    LEFT JOIN packages p ON c.package_id = p.id
    LEFT JOIN mikrotik_routers r ON c.router_id = r.id
    ORDER BY c.created_at DESC
  `);
  res.json(rows.map((r) => ({
    ...r,
    package: r.package_name ? { id: r.package_id, name: r.package_name, price: r.package_price, speed_up: r.package_speed_up, speed_down: r.package_speed_down } : null,
    router: r.router_name ? { id: r.router_id, name: r.router_name } : null,
  })));
});

app.post('/api/customers', authMiddleware, async (req, res) => {
  const f = req.body;
  const row = await queryOne(
    `INSERT INTO customers (customer_code, name, phone, email, address, latitude, longitude, package_id, router_id, pppoe_username, pppoe_password, service_type, status, install_date, billing_day, notes)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16) RETURNING *`,
    [f.customer_code, f.name, f.phone || null, f.email || null, f.address || null, f.latitude || null, f.longitude || null,
     f.package_id || null, f.router_id || null, f.pppoe_username || null, f.pppoe_password || null, f.service_type || 'pppoe',
     f.status || 'active', f.install_date || null, f.billing_day || 1, f.notes || null]
  );
  res.json(row);
});

app.put('/api/customers/:id', authMiddleware, async (req, res) => {
  const f = req.body;
  const row = await queryOne(
    `UPDATE customers SET customer_code=$1, name=$2, phone=$3, email=$4, address=$5, latitude=$6, longitude=$7, package_id=$8, router_id=$9,
     pppoe_username=$10, pppoe_password=$11, service_type=$12, status=$13, install_date=$14, billing_day=$15, notes=$16, updated_at=now() WHERE id=$17 RETURNING *`,
    [f.customer_code, f.name, f.phone || null, f.email || null, f.address || null, f.latitude || null, f.longitude || null,
     f.package_id || null, f.router_id || null, f.pppoe_username || null, f.pppoe_password || null, f.service_type, f.status,
     f.install_date || null, f.billing_day, f.notes || null, req.params.id]
  );
  res.json(row);
});

app.delete('/api/customers/:id', authMiddleware, async (req, res) => {
  await execute('DELETE FROM customers WHERE id = $1', [req.params.id]);
  res.json({ success: true });
});

// ===== INVOICES =====
app.get('/api/invoices', authMiddleware, async (req, res) => {
  const rows = await query(`
    SELECT i.*, c.name as customer_name, c.customer_code, c.phone as customer_phone,
           p.name as package_name
    FROM invoices i
    LEFT JOIN customers c ON i.customer_id = c.id
    LEFT JOIN packages p ON i.package_id = p.id
    ORDER BY i.created_at DESC
  `);
  res.json(rows.map((r) => ({
    ...r,
    customer: r.customer_name ? { id: r.customer_id, name: r.customer_name, customer_code: r.customer_code, phone: r.customer_phone } : null,
    package: r.package_name ? { id: r.package_id, name: r.package_name } : null,
  })));
});

app.post('/api/invoices', authMiddleware, async (req, res) => {
  const f = req.body;
  const row = await queryOne(
    'INSERT INTO invoices (invoice_number, customer_id, package_id, period_month, amount, due_date, status, notes) VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *',
    [f.invoice_number, f.customer_id, f.package_id || null, f.period_month, f.amount, f.due_date, 'unpaid', f.notes || null]
  );
  res.json(row);
});

app.put('/api/invoices/:id', authMiddleware, async (req, res) => {
  const f = req.body;
  const row = await queryOne(
    'UPDATE invoices SET invoice_number=$1, customer_id=$2, package_id=$3, period_month=$4, amount=$5, due_date=$6, notes=$7, updated_at=now() WHERE id=$8 RETURNING *',
    [f.invoice_number, f.customer_id, f.package_id || null, f.period_month, f.amount, f.due_date, f.notes || null, req.params.id]
  );
  res.json(row);
});

app.delete('/api/invoices/:id', authMiddleware, async (req, res) => {
  await execute('DELETE FROM invoices WHERE id = $1', [req.params.id]);
  res.json({ success: true });
});

app.post('/api/invoices/bulk-generate', authMiddleware, async (req, res) => {
  const { period } = req.body;
  const now = new Date();
  const per = period || `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  const customers = await query("SELECT c.*, p.price FROM customers c LEFT JOIN packages p ON c.package_id = p.id WHERE c.status IN ('active','online') AND p.price IS NOT NULL");
  let count = 0;
  for (const c of customers) {
    const existing = await queryOne('SELECT id FROM invoices WHERE customer_id = $1 AND period_month = $2', [c.id, per]);
    if (existing) continue;
    const invNum = `INV-${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}${String(now.getDate()).padStart(2, '0')}-${String(Math.floor(Math.random() * 10000)).padStart(4, '0')}`;
    const dueDate = new Date(now.getFullYear(), now.getMonth(), c.billing_day || 1);
    await execute(
      'INSERT INTO invoices (invoice_number, customer_id, package_id, period_month, amount, due_date, status) VALUES ($1,$2,$3,$4,$5,$6,$7)',
      [invNum, c.id, c.package_id, per, c.price, dueDate.toISOString().split('T')[0], 'unpaid']
    );
    count++;
  }
  res.json({ success: true, generated: count });
});

// ===== PAYMENTS =====
app.post('/api/payments', authMiddleware, async (req, res) => {
  const { invoice_id, customer_id, amount, method, reference, notes } = req.body;
  const payAmount = parseFloat(amount) || 0;

  const invoice = await queryOne('SELECT * FROM invoices WHERE id = $1', [invoice_id]);
  if (!invoice) return res.status(404).json({ error: 'Invoice not found' });

  const newPaid = parseFloat(invoice.paid_amount) + payAmount;
  const totalAmount = parseFloat(invoice.amount);
  const newStatus = newPaid >= totalAmount ? 'paid' : 'partial';

  await execute(
    'UPDATE invoices SET paid_amount = $1, status = $2, paid_at = $3, updated_at = now() WHERE id = $4',
    [newPaid, newStatus, newStatus === 'paid' ? new Date().toISOString() : null, invoice_id]
  );

  const payment = await queryOne(
    'INSERT INTO payments (invoice_id, customer_id, amount, method, reference, notes) VALUES ($1,$2,$3,$4,$5,$6) RETURNING *',
    [invoice_id, customer_id, payAmount, method || 'cash', reference || null, notes || null]
  );
  res.json(payment);
});

app.get('/api/payments', authMiddleware, async (req, res) => {
  const rows = await query(`
    SELECT p.*, c.name as customer_name, i.invoice_number
    FROM payments p
    LEFT JOIN customers c ON p.customer_id = c.id
    LEFT JOIN invoices i ON p.invoice_id = i.id
    ORDER BY p.paid_at DESC
  `);
  res.json(rows.map((r) => ({ ...r, customer: r.customer_name ? { id: r.customer_id, name: r.customer_name } : null, invoice: r.invoice_number ? { id: r.invoice_id, invoice_number: r.invoice_number } : null })));
});

// ===== OLTS =====
app.get('/api/olts', authMiddleware, async (req, res) => {
  const rows = await query('SELECT * FROM olts ORDER BY created_at DESC');
  res.json(rows);
});

app.post('/api/olts', authMiddleware, async (req, res) => {
  const f = req.body;
  const row = await queryOne(
    'INSERT INTO olts (name, brand, model, host, snmp_community, ip_address, port_count, latitude, longitude, location, is_active) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING *',
    [f.name, f.brand || 'huawei', f.model || null, f.host || null, f.snmp_community || 'public', f.ip_address || null, f.port_count || 4, f.latitude || null, f.longitude || null, f.location || null, f.is_active !== false]
  );
  res.json(row);
});

app.put('/api/olts/:id', authMiddleware, async (req, res) => {
  const f = req.body;
  const row = await queryOne(
    'UPDATE olts SET name=$1, brand=$2, model=$3, host=$4, snmp_community=$5, ip_address=$6, port_count=$7, latitude=$8, longitude=$9, location=$10, is_active=$11, updated_at=now() WHERE id=$12 RETURNING *',
    [f.name, f.brand, f.model || null, f.host || null, f.snmp_community, f.ip_address || null, f.port_count, f.latitude || null, f.longitude || null, f.location || null, f.is_active, req.params.id]
  );
  res.json(row);
});

app.delete('/api/olts/:id', authMiddleware, async (req, res) => {
  await execute('DELETE FROM olts WHERE id = $1', [req.params.id]);
  res.json({ success: true });
});

// ===== ONT DEVICES =====
app.get('/api/onts', authMiddleware, async (req, res) => {
  const rows = await query(`
    SELECT o.*, ol.name as olt_name, c.name as customer_name
    FROM ont_devices o
    LEFT JOIN olts ol ON o.olt_id = ol.id
    LEFT JOIN customers c ON o.customer_id = c.id
    ORDER BY o.created_at DESC
  `);
  res.json(rows.map((r) => ({ ...r, olt: r.olt_name ? { id: r.olt_id, name: r.olt_name } : null, customer: r.customer_name ? { id: r.customer_id, name: r.customer_name } : null })));
});

app.post('/api/onts', authMiddleware, async (req, res) => {
  const f = req.body;
  const row = await queryOne(
    'INSERT INTO ont_devices (olt_id, olt_port, ont_id, serial_number, customer_id, rx_power, tx_power, temperature, status, distance) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING *',
    [f.olt_id, f.olt_port || 1, f.ont_id, f.serial_number || null, f.customer_id || null, f.rx_power || null, f.tx_power || null, f.temperature || null, f.status || 'online', f.distance || null]
  );
  res.json(row);
});

app.put('/api/onts/:id', authMiddleware, async (req, res) => {
  const f = req.body;
  const row = await queryOne(
    'UPDATE ont_devices SET olt_id=$1, olt_port=$2, ont_id=$3, serial_number=$4, customer_id=$5, rx_power=$6, tx_power=$7, temperature=$8, status=$9, distance=$10, updated_at=now() WHERE id=$11 RETURNING *',
    [f.olt_id, f.olt_port, f.ont_id, f.serial_number || null, f.customer_id || null, f.rx_power || null, f.tx_power || null, f.temperature || null, f.status, f.distance || null, req.params.id]
  );
  res.json(row);
});

app.delete('/api/onts/:id', authMiddleware, async (req, res) => {
  await execute('DELETE FROM ont_devices WHERE id = $1', [req.params.id]);
  res.json({ success: true });
});

// Brand-specific SNMP OID maps for ONT/ONU optical monitoring
const SNMP_OID_MAPS = {
  huawei: {
    rxPower: '1.3.6.1.4.1.2011.6.128.1.1.2.43.1.3',
    txPower: '1.3.6.1.4.1.2011.6.128.1.1.2.43.1.4',
    temperature: '1.3.6.1.4.1.2011.6.128.1.1.2.43.1.5',
    distance: '1.3.6.1.4.1.2011.6.128.1.1.2.43.1.6',
    ontStatus: '1.3.6.1.4.1.2011.6.128.1.1.2.62.1.22',
    rxDivisor: 100,
    tempDivisor: 100,
    distDivisor: 1000,
  },
  vsol: {
    // VSOL enterprise OID: 37950 — GPON ONU DDM table
    rxPower: '1.3.6.1.4.1.37950.1.1.5.10.12.2.1.7',
    txPower: '1.3.6.1.4.1.37950.1.1.5.10.12.2.1.8',
    temperature: '1.3.6.1.4.1.37950.1.1.5.10.12.2.1.9',
    distance: '1.3.6.1.4.1.37950.1.1.5.10.12.2.1.10',
    ontStatus: '1.3.6.1.4.1.37950.1.1.5.10.12.2.1.1',
    rxDivisor: 100,
    tempDivisor: 100,
    distDivisor: 1000,
  },
  'vsol-epon': {
    // VSOL EPON OLT (V1600D-MINI etc.) — enterprise OID 37950, EPON ONU table
    rxPower: '1.3.6.1.4.1.37950.1.1.5.10.7.1.5',
    txPower: '1.3.6.1.4.1.37950.1.1.5.10.7.1.6',
    temperature: '1.3.6.1.4.1.37950.1.1.5.10.7.1.7',
    distance: '1.3.6.1.4.1.37950.1.1.5.10.7.1.8',
    ontStatus: '1.3.6.1.4.1.37950.1.1.5.10.7.1.1',
    rxDivisor: 100,
    tempDivisor: 100,
    distDivisor: 1000,
  },
  zte: {
    rxPower: '1.3.6.1.4.1.3902.1015.1010.1.1.1.3',
    txPower: '1.3.6.1.4.1.3902.1015.1010.1.1.1.4',
    temperature: '1.3.6.1.4.1.3902.1015.1010.1.1.1.5',
    distance: '1.3.6.1.4.1.3902.1015.1010.1.1.1.6',
    ontStatus: '1.3.6.1.4.1.3902.1015.1010.1.1.1.1',
    rxDivisor: 100,
    tempDivisor: 100,
    distDivisor: 1000,
  },
  fiberhome: {
    rxPower: '1.3.6.1.4.1.5875.800.1.1.1.1.1.14.1',
    txPower: '1.3.6.1.4.1.5875.800.1.1.1.1.1.15.1',
    temperature: '1.3.6.1.4.1.5875.800.1.1.1.1.1.16.1',
    distance: '1.3.6.1.4.1.5875.800.1.1.1.1.1.17.1',
    ontStatus: '1.3.6.1.4.1.5875.800.1.1.1.1.1.1.1',
    rxDivisor: 100,
    tempDivisor: 100,
    distDivisor: 1000,
  },
  'c-data': {
    // C-Data uses similar OIDs to VSOL
    rxPower: '1.3.6.1.4.1.37950.1.1.5.10.12.2.1.7',
    txPower: '1.3.6.1.4.1.37950.1.1.5.10.12.2.1.8',
    temperature: '1.3.6.1.4.1.37950.1.1.5.10.12.2.1.9',
    distance: '1.3.6.1.4.1.37950.1.1.5.10.12.2.1.10',
    ontStatus: '1.3.6.1.4.1.37950.1.1.5.10.12.2.1.1',
    rxDivisor: 100,
    tempDivisor: 100,
    distDivisor: 1000,
  },
  bdcom: {
    rxPower: '1.3.6.1.4.1.3320.101.108.1.3',
    txPower: '1.3.6.1.4.1.3320.101.107.1.3',
    temperature: '1.3.6.1.4.1.3320.101.108.1.5',
    distance: '1.3.6.1.4.1.3320.101.108.1.6',
    ontStatus: '1.3.6.1.4.1.3320.101.101.1.1',
    rxDivisor: 100,
    tempDivisor: 100,
    distDivisor: 1000,
  },
  other: {
    // Default to Huawei OIDs
    rxPower: '1.3.6.1.4.1.2011.6.128.1.1.2.43.1.3',
    txPower: '1.3.6.1.4.1.2011.6.128.1.1.2.43.1.4',
    temperature: '1.3.6.1.4.1.2011.6.128.1.1.2.43.1.5',
    distance: '1.3.6.1.4.1.2011.6.128.1.1.2.43.1.6',
    ontStatus: '1.3.6.1.4.1.2011.6.128.1.1.2.62.1.22',
    rxDivisor: 100,
    tempDivisor: 100,
    distDivisor: 1000,
  },
};

function snmpGet(session, oids) {
  return new Promise((resolve, reject) => {
    session.get(oids, (err, varbinds) => err ? reject(err) : resolve(varbinds));
  });
}

function snmpWalk(session, oid) {
  return new Promise((resolve, reject) => {
    const results = [];
    session.walk(oid, (varbinds) => {
      for (const vb of varbinds) {
        if (vb instanceof snmp.RequestError) return reject(vb);
        results.push(vb);
      }
    }, (err) => {
      if (err) return reject(err);
      resolve(results);
    });
  });
}

app.post('/api/olts/:id/read', authMiddleware, async (req, res) => {
  const olt = await queryOne('SELECT * FROM olts WHERE id = $1', [req.params.id]);
  if (!olt) return res.status(404).json({ error: 'OLT not found' });
  const onts = await query('SELECT * FROM ont_devices WHERE olt_id = $1', [req.params.id]);

  const oltHost = olt.ip_address || olt.host;
  if (!oltHost) {
    return res.status(400).json({ error: 'OLT tidak memiliki IP address - isi IP address OLT terlebih dahulu' });
  }

  if (onts.length === 0) {
    return res.json({ success: false, read: 0, snmp: false, message: 'Tidak ada ONT terdaftar di OLT ini. Tambahkan ONT atau gunakan "Cari ONT" terlebih dahulu.' });
  }

  const community = olt.snmp_community || 'public';
  const oidMap = SNMP_OID_MAPS[olt.brand] || SNMP_OID_MAPS.other;
  const highAttThreshold = -25;
  const criticalThreshold = -28;
  let readCount = 0;
  let snmpSuccess = false;
  let snmpError = '';

  try {
    const session = snmp.createSession(oltHost, community, { timeout: 5000, retries: 1, port: 161 });

    for (const ont of onts) {
      try {
        const oids = [
          `${oidMap.rxPower}.${ont.ont_id}`,
          `${oidMap.txPower}.${ont.ont_id}`,
          `${oidMap.temperature}.${ont.ont_id}`,
          `${oidMap.distance}.${ont.ont_id}`,
        ];
        const varbinds = await snmpGet(session, oids);

        let newRx = null, newTx = null, newTemp = null, newDist = null;
        for (const vb of varbinds) {
          if (vb.oid.startsWith(oidMap.rxPower) && vb.value !== null) newRx = parseFloat(vb.value.toString()) / oidMap.rxDivisor;
          else if (vb.oid.startsWith(oidMap.txPower) && vb.value !== null) newTx = parseFloat(vb.value.toString()) / (oidMap.txDivisor || oidMap.rxDivisor);
          else if (vb.oid.startsWith(oidMap.temperature) && vb.value !== null) newTemp = parseFloat(vb.value.toString()) / oidMap.tempDivisor;
          else if (vb.oid.startsWith(oidMap.distance) && vb.value !== null) newDist = parseFloat(vb.value.toString()) / oidMap.distDivisor;
        }

        const newStatus = newRx !== null && newRx < criticalThreshold ? 'los' : 'online';
        await execute(
          'UPDATE ont_devices SET rx_power = $1, tx_power = $2, temperature = $3, distance = $4, status = $5, last_seen = now(), updated_at = now() WHERE id = $6',
          [newRx, newTx, newTemp, newDist, newStatus, ont.id]
        );
        readCount++;
        snmpSuccess = true;

        if (newRx !== null && newRx < highAttThreshold) {
          await execute(
            'INSERT INTO alerts (type, severity, title, message, ref_type, ref_id) VALUES ($1,$2,$3,$4,$5,$6)',
            ['high_attenuation', newRx < criticalThreshold ? 'critical' : 'warning', `Redaman Tinggi - ${ont.ont_id}`, `ONT ${ont.ont_id} di OLT ${olt.name} port ${ont.olt_port} memiliki redaman ${newRx} dBm`, 'ont', ont.id]
          );
        }
      } catch (err) {
        snmpError = err.message || String(err);
      }
    }
    session.close();
  } catch (snmpErr) {
    snmpError = snmpErr.message || String(snmpErr);
  }

  let message;
  if (snmpSuccess) {
    message = `Berhasil membaca ${readCount} ONT via SNMP (${olt.brand})`;
  } else {
    const isTimeout = snmpError.includes('timed out') || snmpError.includes('timeout');
    const isRefused = snmpError.includes('refused') || snmpError.includes('ECONNREFUSED');
    const isUnreachable = snmpError.includes('unreachable') || snmpError.includes('EHOSTUNREACH');
    if (isTimeout) {
      message = `SNMP timeout ke ${oltHost} - periksa: (1) IP OLT benar, (2) SNMP service aktif di OLT, (3) SNMP community cocok, (4) port 161 tidak diblokir firewall`;
    } else if (isRefused) {
      message = `SNMP ditolak oleh ${oltHost} - pastikan SNMP service aktif di OLT`;
    } else if (isUnreachable) {
      message = `OLT ${oltHost} tidak dapat dijangkau - periksa jaringan`;
    } else if (snmpError) {
      message = `SNMP gagal: ${snmpError}`;
    } else {
      message = `SNMP gagal - periksa konfigurasi OLT (IP: ${oltHost}, community: ${community}, brand: ${olt.brand})`;
    }
  }

  res.json({ success: snmpSuccess, read: readCount, snmp: snmpSuccess, message });
});

// Auto-discover ONTs via SNMP walk
app.post('/api/olts/:id/discover', authMiddleware, async (req, res) => {
  const olt = await queryOne('SELECT * FROM olts WHERE id = $1', [req.params.id]);
  if (!olt) return res.status(404).json({ error: 'OLT not found' });

  const oltHost = olt.ip_address || olt.host;
  if (!oltHost) {
    return res.status(400).json({ error: 'OLT tidak memiliki IP address' });
  }

  const community = olt.snmp_community || 'public';
  const oidMap = SNMP_OID_MAPS[olt.brand] || SNMP_OID_MAPS.other;
  const existingOnts = await query('SELECT ont_id FROM ont_devices WHERE olt_id = $1', [req.params.id]);
  const existingIds = new Set(existingOnts.map((o) => o.ont_id));

  let discovered = 0;
  let snmpSuccess = false;
  let snmpError = '';

  try {
    const session = snmp.createSession(oltHost, community, { timeout: 5000, retries: 1, port: 161 });

    // Walk the ONT status table to discover all ONTs
    const statusEntries = await snmpWalk(session, oidMap.ontStatus);

    for (const vb of statusEntries) {
      // Extract ONT ID from OID suffix (last component)
      const parts = vb.oid.split('.');
      const ontId = parts[parts.length - 1];
      if (!ontId || existingIds.has(ontId)) continue;

      // Parse status: 1 = online, 2 = offline (varies by brand)
      const isOnline = parseInt(vb.value.toString()) === 1;

      // Try to read optical power for this ONT
      let rxPower = null;
      try {
        const opticalVarbinds = await snmpGet(session, [`${oidMap.rxPower}.${ontId}`]);
        for (const ovb of opticalVarbinds) {
          if (ovb.oid.startsWith(oidMap.rxPower) && ovb.value !== null) {
            rxPower = parseFloat(ovb.value.toString()) / oidMap.rxDivisor;
          }
        }
      } catch { /* optical read failed, still create the ONT record */ }

      const status = isOnline ? 'online' : 'offline';
      await execute(
        'INSERT INTO ont_devices (olt_id, olt_port, ont_id, rx_power, status) VALUES ($1, $2, $3, $4, $5)',
        [req.params.id, 1, ontId, rxPower, status]
      );
      discovered++;
      snmpSuccess = true;
    }

    session.close();
  } catch (snmpErr) {
    snmpError = snmpErr.message || String(snmpErr);
  }

  let message;
  if (snmpSuccess) {
    message = `Ditemukan ${discovered} ONT baru via SNMP (${olt.brand})`;
  } else {
    const isTimeout = snmpError.includes('timed out') || snmpError.includes('timeout');
    const isRefused = snmpError.includes('refused') || snmpError.includes('ECONNREFUSED');
    const isUnreachable = snmpError.includes('unreachable') || snmpError.includes('EHOSTUNREACH');
    if (isTimeout) {
      message = `SNMP walk timeout ke ${oltHost} - periksa: (1) IP OLT benar, (2) SNMP service aktif, (3) community cocok, (4) port 161 tidak diblokir`;
    } else if (isRefused) {
      message = `SNMP ditolak oleh ${oltHost} - pastikan SNMP service aktif di OLT`;
    } else if (isUnreachable) {
      message = `OLT ${oltHost} tidak dapat dijangkau - periksa jaringan`;
    } else if (snmpError) {
      message = `SNMP walk gagal: ${snmpError}`;
    } else {
      message = `SNMP walk gagal - periksa konfigurasi OLT (IP: ${oltHost}, community: ${community}, brand: ${olt.brand})`;
    }
  }

  res.json({ success: snmpSuccess, discovered, snmp: snmpSuccess, message });
});

// ===== ODP =====
app.get('/api/odp', authMiddleware, async (req, res) => {
  const rows = await query(`
    SELECT o.*, ol.name as olt_name
    FROM odp o
    LEFT JOIN olts ol ON o.olt_id = ol.id
    ORDER BY o.created_at DESC
  `);
  res.json(rows.map((r) => ({ ...r, olt: r.olt_name ? { id: r.olt_id, name: r.olt_name } : null })));
});

app.post('/api/odp', authMiddleware, async (req, res) => {
  const f = req.body;
  const row = await queryOne(
    'INSERT INTO odp (odp_code, name, olt_id, olt_port, latitude, longitude, location, port_count, used_ports, splitter_ratio, is_active) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING *',
    [f.odp_code, f.name, f.olt_id || null, f.olt_port || 1, f.latitude || null, f.longitude || null, f.location || null, f.port_count || 8, 0, f.splitter_ratio || '1:8', f.is_active !== false]
  );
  const portCount = f.port_count || 8;
  for (let i = 1; i <= portCount; i++) {
    await execute('INSERT INTO odp_ports (odp_id, port_number, status) VALUES ($1, $2, $3)', [row.id, i, 'available']);
  }
  res.json(row);
});

app.put('/api/odp/:id', authMiddleware, async (req, res) => {
  const f = req.body;
  const row = await queryOne(
    'UPDATE odp SET odp_code=$1, name=$2, olt_id=$3, olt_port=$4, latitude=$5, longitude=$6, location=$7, port_count=$8, splitter_ratio=$9, is_active=$10, updated_at=now() WHERE id=$11 RETURNING *',
    [f.odp_code, f.name, f.olt_id || null, f.olt_port, f.latitude || null, f.longitude || null, f.location || null, f.port_count, f.splitter_ratio, f.is_active, req.params.id]
  );
  res.json(row);
});

app.delete('/api/odp/:id', authMiddleware, async (req, res) => {
  await execute('DELETE FROM odp WHERE id = $1', [req.params.id]);
  res.json({ success: true });
});

app.get('/api/odp/:id/ports', authMiddleware, async (req, res) => {
  const rows = await query(`
    SELECT op.*, c.name as customer_name
    FROM odp_ports op
    LEFT JOIN customers c ON op.customer_id = c.id
    WHERE op.odp_id = $1
    ORDER BY op.port_number
  `, [req.params.id]);
  res.json(rows.map((r) => ({ ...r, customer: r.customer_name ? { id: r.customer_id, name: r.customer_name } : null })));
});

app.put('/api/odp-ports/:id', authMiddleware, async (req, res) => {
  const f = req.body;
  const row = await queryOne(
    'UPDATE odp_ports SET customer_id=$1, status=$2, rx_power=$3, cable_length=$4, notes=$5, updated_at=now() WHERE id=$6 RETURNING *',
    [f.customer_id || null, f.status, f.rx_power || null, f.cable_length || null, f.notes || null, req.params.id]
  );
  // Update used_ports count
  if (row) {
    const usedCount = await queryOne('SELECT COUNT(*) as cnt FROM odp_ports WHERE odp_id = $1 AND status = $2', [row.odp_id, 'used']);
    await execute('UPDATE odp SET used_ports = $1, updated_at = now() WHERE id = $2', [parseInt(usedCount.cnt), row.odp_id]);
  }
  res.json(row);
});

// ===== CABLE ROUTES =====
app.get('/api/cable-routes', authMiddleware, async (req, res) => {
  const rows = await query('SELECT * FROM cable_routes ORDER BY created_at DESC');
  res.json(rows);
});

app.post('/api/cable-routes', authMiddleware, async (req, res) => {
  const f = req.body;
  const row = await queryOne(
    'INSERT INTO cable_routes (name, from_type, from_id, to_type, to_id, cable_type, core_count, length, attenuation, is_active) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING *',
    [f.name, f.from_type, f.from_id, f.to_type, f.to_id, f.cable_type || 'fiber', f.core_count || 4, f.length || null, f.attenuation || null, f.is_active !== false]
  );
  res.json(row);
});

app.put('/api/cable-routes/:id', authMiddleware, async (req, res) => {
  const f = req.body;
  const row = await queryOne(
    'UPDATE cable_routes SET name=$1, from_type=$2, from_id=$3, to_type=$4, to_id=$5, cable_type=$6, core_count=$7, length=$8, attenuation=$9, is_active=$10, updated_at=now() WHERE id=$11 RETURNING *',
    [f.name, f.from_type, f.from_id, f.to_type, f.to_id, f.cable_type, f.core_count, f.length || null, f.attenuation || null, f.is_active, req.params.id]
  );
  res.json(row);
});

app.delete('/api/cable-routes/:id', authMiddleware, async (req, res) => {
  await execute('DELETE FROM cable_routes WHERE id = $1', [req.params.id]);
  res.json({ success: true });
});

// ===== ASSETS =====
app.get('/api/assets', authMiddleware, async (req, res) => {
  const rows = await query('SELECT * FROM assets ORDER BY created_at DESC');
  res.json(rows);
});

app.post('/api/assets', authMiddleware, async (req, res) => {
  const f = req.body;
  const row = await queryOne(
    'INSERT INTO assets (asset_code, name, category, brand, model, serial_number, quantity, unit, purchase_price, purchase_date, location, assigned_to, condition, is_active) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14) RETURNING *',
    [f.asset_code, f.name, f.category || 'other', f.brand || null, f.model || null, f.serial_number || null, f.quantity || 1, f.unit || null, f.purchase_price || 0, f.purchase_date || null, f.location || null, f.assigned_to || null, f.condition || 'good', f.is_active !== false]
  );
  res.json(row);
});

app.put('/api/assets/:id', authMiddleware, async (req, res) => {
  const f = req.body;
  const row = await queryOne(
    'UPDATE assets SET asset_code=$1, name=$2, category=$3, brand=$4, model=$5, serial_number=$6, quantity=$7, unit=$8, purchase_price=$9, purchase_date=$10, location=$11, assigned_to=$12, condition=$13, is_active=$14, updated_at=now() WHERE id=$15 RETURNING *',
    [f.asset_code, f.name, f.category, f.brand || null, f.model || null, f.serial_number || null, f.quantity, f.unit || null, f.purchase_price, f.purchase_date || null, f.location || null, f.assigned_to || null, f.condition, f.is_active, req.params.id]
  );
  res.json(row);
});

app.delete('/api/assets/:id', authMiddleware, async (req, res) => {
  await execute('DELETE FROM assets WHERE id = $1', [req.params.id]);
  res.json({ success: true });
});

// ===== ALERTS =====
app.get('/api/alerts', authMiddleware, async (req, res) => {
  const rows = await query('SELECT * FROM alerts ORDER BY created_at DESC LIMIT 100');
  res.json(rows);
});

app.put('/api/alerts/:id/read', authMiddleware, async (req, res) => {
  await execute('UPDATE alerts SET is_read = true WHERE id = $1', [req.params.id]);
  res.json({ success: true });
});

app.put('/api/alerts/:id/resolve', authMiddleware, async (req, res) => {
  await execute('UPDATE alerts SET is_resolved = true, is_read = true, resolved_at = now() WHERE id = $1', [req.params.id]);
  res.json({ success: true });
});

app.put('/api/alerts/read-all', authMiddleware, async (req, res) => {
  await execute('UPDATE alerts SET is_read = true WHERE is_read = false');
  res.json({ success: true });
});

// ===== SETTINGS =====
app.get('/api/settings', authMiddleware, async (req, res) => {
  const rows = await query('SELECT * FROM settings');
  res.json(rows);
});

app.put('/api/settings', authMiddleware, async (req, res) => {
  const entries = req.body.entries || [];
  for (const entry of entries) {
    const existing = await queryOne('SELECT id FROM settings WHERE key = $1', [entry.key]);
    if (existing) {
      await execute('UPDATE settings SET value = $1, updated_at = now() WHERE key = $2', [entry.value, entry.key]);
    } else {
      await execute('INSERT INTO settings (key, value, category) VALUES ($1, $2, $3)', [entry.key, entry.value, entry.category || 'general']);
    }
  }
  res.json({ success: true });
});

// ===== RATIO CONFIGS =====
app.get('/api/ratio-configs', authMiddleware, async (req, res) => {
  const rows = await query('SELECT * FROM ratio_configs ORDER BY created_at DESC');
  res.json(rows);
});

app.post('/api/ratio-configs', authMiddleware, async (req, res) => {
  const f = req.body;
  const row = await queryOne(
    'INSERT INTO ratio_configs (name, split_ratio, loss_db, description) VALUES ($1,$2,$3,$4) RETURNING *',
    [f.name, f.split_ratio, f.loss_db || 0, f.description || null]
  );
  res.json(row);
});

app.delete('/api/ratio-configs/:id', authMiddleware, async (req, res) => {
  await execute('DELETE FROM ratio_configs WHERE id = $1', [req.params.id]);
  res.json({ success: true });
});

// ===== MIKROTIK API PROXY =====
app.post('/api/mikrotik/execute', authMiddleware, async (req, res) => {
  const { router_id, command } = req.body;
  const router = await queryOne('SELECT * FROM mikrotik_routers WHERE id = $1', [router_id]);
  if (!router) return res.status(404).json({ error: 'Router not found' });
  const result = await executeCommand({ host: router.host, api_port: router.api_port, username: router.username, password: router.password, use_ssl: router.use_ssl }, command);
  res.json(result);
});

// ===== MIKROTIK SYNC =====
app.get('/api/mikrotik/:id/pppoe-secrets', authMiddleware, async (req, res) => {
  const router = await queryOne('SELECT * FROM mikrotik_routers WHERE id = $1', [req.params.id]);
  if (!router) return res.status(404).json({ error: 'Router not found' });
  const result = await getPppoeSecrets({ host: router.host, api_port: router.api_port, username: router.username, password: router.password, use_ssl: router.use_ssl });
  res.json(result);
});

app.get('/api/mikrotik/:id/hotspot-users', authMiddleware, async (req, res) => {
  const router = await queryOne('SELECT * FROM mikrotik_routers WHERE id = $1', [req.params.id]);
  if (!router) return res.status(404).json({ error: 'Router not found' });
  const result = await getHotspotUsers({ host: router.host, api_port: router.api_port, username: router.username, password: router.password, use_ssl: router.use_ssl });
  res.json(result);
});

app.get('/api/mikrotik/:id/pppoe-active', authMiddleware, async (req, res) => {
  const router = await queryOne('SELECT * FROM mikrotik_routers WHERE id = $1', [req.params.id]);
  if (!router) return res.status(404).json({ error: 'Router not found' });
  const result = await getPppoeActive({ host: router.host, api_port: router.api_port, username: router.username, password: router.password, use_ssl: router.use_ssl });
  res.json(result);
});

app.get('/api/mikrotik/:id/hotspot-active', authMiddleware, async (req, res) => {
  const router = await queryOne('SELECT * FROM mikrotik_routers WHERE id = $1', [req.params.id]);
  if (!router) return res.status(404).json({ error: 'Router not found' });
  const result = await getHotspotActive({ host: router.host, api_port: router.api_port, username: router.username, password: router.password, use_ssl: router.use_ssl });
  res.json(result);
});

app.post('/api/mikrotik/:id/sync-pppoe', authMiddleware, async (req, res) => {
  const router = await queryOne('SELECT * FROM mikrotik_routers WHERE id = $1', [req.params.id]);
  if (!router) return res.status(404).json({ error: 'Router not found' });
  const config = { host: router.host, api_port: router.api_port, username: router.username, password: router.password, use_ssl: router.use_ssl };

  const secretsResult = await getPppoeSecrets(config);
  if (!secretsResult.success) return res.status(502).json({ error: secretsResult.error });

  const activeResult = await getPppoeActive(config);
  const activeNames = new Set((activeResult.success ? activeResult.data : []).map((a) => a.name));

  let synced = 0;
  let updated = 0;
  for (const secret of secretsResult.data) {
    const existing = await queryOne('SELECT id FROM customers WHERE pppoe_username = $1 AND router_id = $2', [secret.name, router.id]);
    const isOnline = activeNames.has(secret.name);
    const status = secret.disabled ? 'suspended' : (isOnline ? 'online' : 'active');

    if (existing) {
      await execute(`UPDATE customers SET pppoe_password = $1, status = $2, name = COALESCE(NULLIF($3, ''), name), updated_at = now() WHERE id = $4`,
        [secret.password, status, secret.comment || '', existing.id]);
      updated++;
    } else {
      const code = `MK-${Date.now().toString(36)}-${Math.floor(Math.random() * 10000).toString(36)}`;
      await execute(
        'INSERT INTO customers (customer_code, name, phone, pppoe_username, pppoe_password, service_type, status, router_id, billing_day) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)',
        [code, secret.comment || secret.name, null, secret.name, secret.password, 'pppoe', status, router.id, 1]
      );
      synced++;
    }
  }
  res.json({ success: true, synced, updated, total: secretsResult.data.length, active: activeNames.size });
});

app.post('/api/mikrotik/:id/sync-hotspot', authMiddleware, async (req, res) => {
  const router = await queryOne('SELECT * FROM mikrotik_routers WHERE id = $1', [req.params.id]);
  if (!router) return res.status(404).json({ error: 'Router not found' });
  const config = { host: router.host, api_port: router.api_port, username: router.username, password: router.password, use_ssl: router.use_ssl };

  const usersResult = await getHotspotUsers(config);
  if (!usersResult.success) return res.status(502).json({ error: usersResult.error });

  const activeResult = await getHotspotActive(config);
  const activeUsers = new Set((activeResult.success ? activeResult.data : []).map((a) => a.user));

  let synced = 0;
  let updated = 0;
  for (const user of usersResult.data) {
    const existing = await queryOne('SELECT id FROM customers WHERE pppoe_username = $1 AND router_id = $2', [user.name, router.id]);
    const isOnline = activeUsers.has(user.name);
    const status = user.disabled ? 'suspended' : (isOnline ? 'online' : 'active');

    if (existing) {
      await execute('UPDATE customers SET pppoe_password = $1, status = $2, updated_at = now() WHERE id = $3',
        [user.password, status, existing.id]);
      updated++;
    } else {
      const code = `HS-${Date.now().toString(36)}-${Math.floor(Math.random() * 10000).toString(36)}`;
      await execute(
        'INSERT INTO customers (customer_code, name, phone, pppoe_username, pppoe_password, service_type, status, router_id, billing_day) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9)',
        [code, user.comment || user.name, null, user.name, user.password, 'hotspot', status, router.id, 1]
      );
      synced++;
    }
  }
  res.json({ success: true, synced, updated, total: usersResult.data.length, active: activeUsers.size });
});

app.post('/api/mikrotik/:id/add-pppoe', authMiddleware, async (req, res) => {
  const router = await queryOne('SELECT * FROM mikrotik_routers WHERE id = $1', [req.params.id]);
  if (!router) return res.status(404).json({ error: 'Router not found' });
  const config = { host: router.host, api_port: router.api_port, username: router.username, password: router.password, use_ssl: router.use_ssl };
  const result = await addPppoeSecret(config, req.body);
  res.json(result);
});

app.post('/api/mikrotik/:id/toggle-pppoe', authMiddleware, async (req, res) => {
  const router = await queryOne('SELECT * FROM mikrotik_routers WHERE id = $1', [req.params.id]);
  if (!router) return res.status(404).json({ error: 'Router not found' });
  const config = { host: router.host, api_port: router.api_port, username: router.username, password: router.password, use_ssl: router.use_ssl };
  const { name, action } = req.body;
  const result = action === 'enable' ? await enablePppoeSecret(config, name) : await disablePppoeSecret(config, name);
  res.json(result);
});

app.post('/api/mikrotik/:id/remove-pppoe', authMiddleware, async (req, res) => {
  const router = await queryOne('SELECT * FROM mikrotik_routers WHERE id = $1', [req.params.id]);
  if (!router) return res.status(404).json({ error: 'Router not found' });
  const config = { host: router.host, api_port: router.api_port, username: router.username, password: router.password, use_ssl: router.use_ssl };
  const result = await removePppoeSecret(config, req.body.name);
  res.json(result);
});

// ===== MIKROTIK SYSTEM MONITORING =====
app.get('/api/mikrotik/:id/system-resources', authMiddleware, async (req, res) => {
  const router = await queryOne('SELECT * FROM mikrotik_routers WHERE id = $1', [req.params.id]);
  if (!router) return res.status(404).json({ error: 'Router not found' });
  const config = { host: router.host, api_port: router.api_port, username: router.username, password: router.password, use_ssl: router.use_ssl };

  const [sysRes, sysId, sysResHealth, sysClock] = await Promise.all([
    executeCommand(config, '/system/resource/print'),
    executeCommand(config, '/system/identity/print'),
    executeCommand(config, '/system/resource/health/print'),
    executeCommand(config, '/system/clock/print'),
  ]);

  if (!sysRes.success) return res.json({ success: false, error: sysRes.error });

  const r = sysRes.data[0] || {};
  const id = sysId.data[0] || {};
  const health = sysResHealth.data[0] || {};
  const clock = sysClock.data[0] || {};

  res.json({
    success: true,
    data: {
      identity: id.name || router.name,
      uptime: r.uptime || '',
      cpu_load: parseFloat(r['cpu-load']) || 0,
      free_memory: parseInt(r['free-memory']) || 0,
      total_memory: parseInt(r['total-memory']) || 0,
      free_hdd: parseInt(r['free-hdd-space']) || 0,
      total_hdd: parseInt(r['total-hdd-space']) || 0,
      architecture: r.architecture || '',
      platform: r.platform || '',
      board: r['board-name'] || '',
      version: r.version || '',
      write_total: parseInt(r['write-total']) || 0,
      bad_blocks: parseInt(r['bad-blocks']) || 0,
      temperature: parseFloat(health.temperature) || 0,
      voltage: parseFloat(health.voltage) || 0,
      fan_speed: parseFloat(health['fan-speed']) || 0,
      cpu_temperature: parseFloat(health['cpu-temperature']) || 0,
      pc_temperature: parseFloat(health['pc-temperature']) || 0,
      time: clock.time || '',
      date: clock.date || '',
      timezone: clock['time-zone-name'] || '',
    },
  });
});

app.get('/api/mikrotik/:id/interfaces', authMiddleware, async (req, res) => {
  const router = await queryOne('SELECT * FROM mikrotik_routers WHERE id = $1', [req.params.id]);
  if (!router) return res.status(404).json({ error: 'Router not found' });
  const config = { host: router.host, api_port: router.api_port, username: router.username, password: router.password, use_ssl: router.use_ssl };

  const result = await executeCommand(config, '/interface/print');
  if (!result.success) return res.json({ success: false, error: result.error, data: [] });

  const interfaces = (result.data || []).map((i) => ({
    name: i.name || '',
    type: i.type || '',
    mac_address: i['mac-address'] || '',
    running: i.running === 'true',
    disabled: i.disabled === 'true',
    rx_byte: parseInt(i['rx-byte']) || 0,
    tx_byte: parseInt(i['tx-byte']) || 0,
    rx_packet: parseInt(i['rx-packet']) || 0,
    tx_packet: parseInt(i['tx-packet']) || 0,
    rx_error: parseInt(i['rx-error']) || 0,
    tx_error: parseInt(i['tx-error']) || 0,
    mtu: parseInt(i.mtu) || 1500,
    actual_mtu: parseInt(i['actual-mtu']) || 1500,
    l2mtu: parseInt(i.l2mtu) || 0,
    comment: i.comment || '',
  }));

  res.json({ success: true, data: interfaces });
});

const trafficCache = new Map();

app.get('/api/mikrotik/:id/interface-traffic', authMiddleware, async (req, res) => {
  const router = await queryOne('SELECT * FROM mikrotik_routers WHERE id = $1', [req.params.id]);
  if (!router) return res.status(404).json({ error: 'Router not found' });
  const config = { host: router.host, api_port: router.api_port, username: router.username, password: router.password, use_ssl: router.use_ssl };

  const ifName = req.query.interface;
  let ifCmd = '/interface/print';
  if (ifName) ifCmd += ` ?name=${ifName}`;
  const result = await executeCommand(config, ifCmd);
  if (!result.success) return res.json({ success: false, error: result.error, data: [] });

  const now = Date.now();
  const cacheKey = `${router.id}:${ifName || 'all'}`;
  const prev = trafficCache.get(cacheKey);
  const elapsed = prev ? (now - prev.timestamp) / 1000 : 0;

  const traffic = (result.data || []).map((i) => {
    const rxByte = parseInt(i['rx-byte']) || 0;
    const txByte = parseInt(i['tx-byte']) || 0;
    let rxRate = 0, txRate = 0;
    if (prev && elapsed > 0) {
      const prevIface = prev.data?.find((p) => p.name === (i.name || ''));
      if (prevIface) {
        rxRate = Math.max(0, Math.round((rxByte - prevIface.rx_byte) / elapsed));
        txRate = Math.max(0, Math.round((txByte - prevIface.tx_byte) / elapsed));
      }
    }
    return {
      name: i.name || '',
      type: i.type || '',
      running: i.running === 'true',
      disabled: i.disabled === 'true',
      rx_byte: rxByte,
      tx_byte: txByte,
      rx_packet: parseInt(i['rx-packet']) || 0,
      tx_packet: parseInt(i['tx-packet']) || 0,
      rx_error: parseInt(i['rx-error']) || 0,
      tx_error: parseInt(i['tx-error']) || 0,
      rx_rate: rxRate,
      tx_rate: txRate,
    };
  });

  trafficCache.set(cacheKey, { data: traffic, timestamp: now });
  res.json({ success: true, data: traffic, timestamp: now });
});

app.get('/api/mikrotik/:id/pppoe-connections', authMiddleware, async (req, res) => {
  const router = await queryOne('SELECT * FROM mikrotik_routers WHERE id = $1', [req.params.id]);
  if (!router) return res.status(404).json({ error: 'Router not found' });
  const config = { host: router.host, api_port: router.api_port, username: router.username, password: router.password, use_ssl: router.use_ssl };

  const [activeRes, secretsRes] = await Promise.all([
    executeCommand(config, '/ppp/active/print'),
    executeCommand(config, '/ppp/secret/print'),
  ]);

  const active = activeRes.success ? activeRes.data : [];
  const secrets = secretsRes.success ? secretsRes.data : [];

  const connections = active.map((a) => {
    const secret = secrets.find((s) => s.name === a.name) || {};
    return {
      name: a.name || '',
      address: a.address || '',
      uptime: a.uptime || '',
      rx_byte: parseInt(a['rx-byte']) || 0,
      tx_byte: parseInt(a['tx-byte']) || 0,
      rx_rate: parseInt(a['rx-rate']) || 0,
      tx_rate: parseInt(a['tx-rate']) || 0,
      caller_id: a['caller-id'] || '',
      encoding: a.encoding || '',
      service: secret.service || 'pppoe',
      profile: secret.profile || '',
    };
  });

  res.json({ success: true, data: connections, total: secrets.length, active: active.length });
});

// ===== SERVE STATIC FILES =====
const distPath = join(__dirname, '..', 'dist');
if (existsSync(distPath)) {
  app.use(express.static(distPath));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api/')) return next();
    res.sendFile(join(distPath, 'index.html'));
  });
}

// ===== START SERVER =====
async function start() {
  await getDb();
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`ISP Billing System running on port ${PORT}`);
    console.log(`Database: ${process.env.DB_PATH || join(__dirname, '..', 'data', 'ispbilling')}`);
  });
}

start();
