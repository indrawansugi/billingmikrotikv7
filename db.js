import { RouterOSAPI } from 'node-routeros';

function createConnection(config) {
  return new RouterOSAPI({
    host: config.host,
    port: config.api_port || (config.use_ssl ? 8729 : 8728),
    user: config.username,
    password: config.password,
    tls: config.use_ssl ? { rejectUnauthorized: false } : undefined,
    timeout: 15,
  });
}

export async function executeCommand(config, command) {
  const conn = createConnection(config);
  try {
    await conn.connect();
    const params = typeof command === 'string' ? command.split(' ') : command;
    const data = await conn.write(params);
    return { success: true, data };
  } catch (err) {
    const msg = err.message || String(err);
    let friendly = msg;
    if (msg.includes('cannot log in') || msg.includes('CANTLOGIN')) {
      friendly = 'Autentikasi gagal - periksa username dan password API';
    } else if (msg.includes('ETIMEDOUT') || msg.includes('Timed out')) {
      friendly = `Koneksi timeout ke ${config.host} - pastikan IP benar, API service aktif, dan port tidak diblokir firewall`;
    } else if (msg.includes('ECONNREFUSED')) {
      friendly = `Koneksi ditolak oleh ${config.host} - pastikan API${config.use_ssl ? '-SSL' : ''} service aktif di MikroTik`;
    } else if (msg.includes('ENOTFOUND')) {
      friendly = `Host tidak ditemukan: ${config.host}`;
    } else if (msg.includes('EHOSTUNREACH')) {
      friendly = `Host tidak dapat dijangkau: ${config.host} - periksa jaringan`;
    }
    return { success: false, error: friendly };
  } finally {
    try { await conn.close(); } catch { /* already closed */ }
  }
}

export async function testConnection(config) {
  const [idResult, verResult] = await Promise.all([
    executeCommand(config, '/system/identity/print'),
    executeCommand(config, '/system/resource/print'),
  ]);
  if (!idResult.success) {
    return { success: false, error: idResult.error || 'Connection failed' };
  }
  const identity = idResult.data?.[0]?.name || 'connected';
  const version = verResult.success ? (verResult.data?.[0]?.version || '') : '';
  return { success: true, identity, version };
}

export async function getPppoeSecrets(config) {
  const result = await executeCommand(config, '/ppp/secret/print');
  if (!result.success) return { success: false, error: result.error, data: [] };
  const users = (result.data || []).map((r) => ({
    name: r.name || '',
    password: r.password || '',
    service: r.service || 'pppoe',
    profile: r.profile || '',
    comment: r.comment || '',
    disabled: r.disabled === 'true',
  }));
  return { success: true, data: users };
}

export async function getHotspotUsers(config) {
  const result = await executeCommand(config, '/ip/hotspot/user/print');
  if (!result.success) return { success: false, error: result.error, data: [] };
  const users = (result.data || []).map((r) => ({
    name: r.name || '',
    password: r.password || '',
    profile: r.profile || '',
    comment: r.comment || '',
    disabled: r.disabled === 'true',
    uptime: r.uptime || '',
    bytes_in: r['bytes-in'] || '0',
    bytes_out: r['bytes-out'] || '0',
  }));
  return { success: true, data: users };
}

export async function getPppoeActive(config) {
  const result = await executeCommand(config, '/ppp/active/print');
  if (!result.success) return { success: false, error: result.error, data: [] };
  const active = (result.data || []).map((r) => ({
    name: r.name || '',
    address: r.address || '',
    uptime: r.uptime || '',
    rx: r['rx-byte'] || '0',
    tx: r['tx-byte'] || '0',
    caller_id: r['caller-id'] || '',
    encoding: r.encoding || '',
  }));
  return { success: true, data: active };
}

export async function getHotspotActive(config) {
  const result = await executeCommand(config, '/ip/hotspot/active/print');
  if (!result.success) return { success: false, error: result.error, data: [] };
  const active = (result.data || []).map((r) => ({
    user: r.user || '',
    address: r.address || '',
    mac_address: r['mac-address'] || '',
    uptime: r.uptime || '',
    bytes_in: r['bytes-in'] || '0',
    bytes_out: r['bytes-out'] || '0',
    login_by: r['login-by'] || '',
  }));
  return { success: true, data: active };
}

export async function addPppoeSecret(config, user) {
  const params = ['/ppp/secret/add', `=name=${user.name}`, `=password=${user.password}`];
  if (user.profile) params.push(`=profile=${user.profile}`);
  if (user.service) params.push(`=service=${user.service}`);
  return executeCommand(config, params);
}

export async function disablePppoeSecret(config, name) {
  const findResult = await executeCommand(config, ['/ppp/secret/print', `?name=${name}`]);
  if (!findResult.success || !findResult.data || findResult.data.length === 0) {
    return { success: false, error: 'PPPoE user not found' };
  }
  const id = findResult.data[0]['.id'];
  return executeCommand(config, ['/ppp/secret/disable', `=numbers=${id}`]);
}

export async function enablePppoeSecret(config, name) {
  const findResult = await executeCommand(config, ['/ppp/secret/print', `?name=${name}`]);
  if (!findResult.success || !findResult.data || findResult.data.length === 0) {
    return { success: false, error: 'PPPoE user not found' };
  }
  const id = findResult.data[0]['.id'];
  return executeCommand(config, ['/ppp/secret/enable', `=numbers=${id}`]);
}

export async function removePppoeSecret(config, name) {
  const findResult = await executeCommand(config, ['/ppp/secret/print', `?name=${name}`]);
  if (!findResult.success || !findResult.data || findResult.data.length === 0) {
    return { success: false, error: 'PPPoE user not found' };
  }
  const id = findResult.data[0]['.id'];
  return executeCommand(config, ['/ppp/secret/remove', `=numbers=${id}`]);
}
