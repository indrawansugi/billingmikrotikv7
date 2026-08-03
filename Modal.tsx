const API_BASE = '/api';

function getToken(): string | null {
  return localStorage.getItem('token');
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string>),
  };
  if (token) headers['Authorization'] = `Bearer ${token}`;

  const res = await fetch(`${API_BASE}${path}`, { ...options, headers });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: 'Request failed' }));
    throw new Error(err.error || `HTTP ${res.status}`);
  }
  return res.json();
}

export const api = {
  // Auth
  register: (email: string, password: string, fullName: string) =>
    request<{ token: string; user: Profile }>('/auth/register', { method: 'POST', body: JSON.stringify({ email, password, fullName }) }),
  login: (email: string, password: string) =>
    request<{ token: string; user: Profile }>('/auth/login', { method: 'POST', body: JSON.stringify({ email, password }) }),
  getMe: () => request<Profile>('/auth/me'),
  updateProfile: (data: { full_name: string; phone?: string }) =>
    request<Profile>('/auth/profile', { method: 'PUT', body: JSON.stringify(data) }),

  // Packages
  getPackages: () => request<Package[]>('/packages'),
  createPackage: (data: Record<string, unknown>) => request<Package>('/packages', { method: 'POST', body: JSON.stringify(data) }),
  updatePackage: (id: string, data: Record<string, unknown>) => request<Package>(`/packages/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  deletePackage: (id: string) => request(`/packages/${id}`, { method: 'DELETE' }),

  // Routers
  getRouters: () => request<MikrotikRouter[]>('/routers'),
  createRouter: (data: Record<string, unknown>) => request<MikrotikRouter>('/routers', { method: 'POST', body: JSON.stringify(data) }),
  updateRouter: (id: string, data: Record<string, unknown>) => request<MikrotikRouter>(`/routers/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  deleteRouter: (id: string) => request(`/routers/${id}`, { method: 'DELETE' }),
  testRouter: (id: string) => request<{ success: boolean; identity?: string; version?: string; error?: string }>(`/routers/${id}/test`, { method: 'POST' }),

  // Customers
  getCustomers: () => request<Customer[]>('/customers'),
  createCustomer: (data: Record<string, unknown>) => request<Customer>('/customers', { method: 'POST', body: JSON.stringify(data) }),
  updateCustomer: (id: string, data: Record<string, unknown>) => request<Customer>(`/customers/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  deleteCustomer: (id: string) => request(`/customers/${id}`, { method: 'DELETE' }),

  // Invoices
  getInvoices: () => request<Invoice[]>('/invoices'),
  createInvoice: (data: Record<string, unknown>) => request<Invoice>('/invoices', { method: 'POST', body: JSON.stringify(data) }),
  updateInvoice: (id: string, data: Record<string, unknown>) => request<Invoice>(`/invoices/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  deleteInvoice: (id: string) => request(`/invoices/${id}`, { method: 'DELETE' }),
  bulkGenerateInvoices: (period: string) => request<{ success: boolean; generated: number }>('/invoices/bulk-generate', { method: 'POST', body: JSON.stringify({ period }) }),

  // Payments
  getPayments: () => request<Payment[]>('/payments'),
  createPayment: (data: Record<string, unknown>) => request<Payment>('/payments', { method: 'POST', body: JSON.stringify(data) }),

  // OLTs
  getOlts: () => request<Olt[]>('/olts'),
  createOlt: (data: Record<string, unknown>) => request<Olt>('/olts', { method: 'POST', body: JSON.stringify(data) }),
  updateOlt: (id: string, data: Record<string, unknown>) => request<Olt>(`/olts/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  deleteOlt: (id: string) => request(`/olts/${id}`, { method: 'DELETE' }),
  readOlt: (id: string) => request<{ success: boolean; read: number; snmp: boolean; message: string }>(`/olts/${id}/read`, { method: 'POST' }),
  discoverOnts: (id: string) => request<{ success: boolean; discovered: number; snmp: boolean; message: string }>(`/olts/${id}/discover`, { method: 'POST' }),

  // ONTs
  getOnts: () => request<OntDevice[]>('/onts'),
  createOnt: (data: Record<string, unknown>) => request<OntDevice>('/onts', { method: 'POST', body: JSON.stringify(data) }),
  updateOnt: (id: string, data: Record<string, unknown>) => request<OntDevice>(`/onts/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  deleteOnt: (id: string) => request(`/onts/${id}`, { method: 'DELETE' }),

  // ODP
  getOdp: () => request<Odp[]>('/odp'),
  createOdp: (data: Record<string, unknown>) => request<Odp>('/odp', { method: 'POST', body: JSON.stringify(data) }),
  updateOdp: (id: string, data: Record<string, unknown>) => request<Odp>(`/odp/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  deleteOdp: (id: string) => request(`/odp/${id}`, { method: 'DELETE' }),
  getOdpPorts: (odpId: string) => request<OdpPort[]>(`/odp/${odpId}/ports`),
  updateOdpPort: (id: string, data: Record<string, unknown>) => request<OdpPort>(`/odp-ports/${id}`, { method: 'PUT', body: JSON.stringify(data) }),

  // Cable Routes
  getCableRoutes: () => request<CableRoute[]>('/cable-routes'),
  createCableRoute: (data: Record<string, unknown>) => request<CableRoute>('/cable-routes', { method: 'POST', body: JSON.stringify(data) }),
  updateCableRoute: (id: string, data: Record<string, unknown>) => request<CableRoute>(`/cable-routes/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  deleteCableRoute: (id: string) => request(`/cable-routes/${id}`, { method: 'DELETE' }),

  // Assets
  getAssets: () => request<Asset[]>('/assets'),
  createAsset: (data: Record<string, unknown>) => request<Asset>('/assets', { method: 'POST', body: JSON.stringify(data) }),
  updateAsset: (id: string, data: Record<string, unknown>) => request<Asset>(`/assets/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  deleteAsset: (id: string) => request(`/assets/${id}`, { method: 'DELETE' }),

  // Alerts
  getAlerts: () => request<Alert[]>('/alerts'),
  markAlertRead: (id: string) => request(`/alerts/${id}/read`, { method: 'PUT' }),
  resolveAlert: (id: string) => request(`/alerts/${id}/resolve`, { method: 'PUT' }),
  markAllAlertsRead: () => request('/alerts/read-all', { method: 'PUT' }),

  // Settings
  getSettings: () => request<Setting[]>('/settings'),
  saveSettings: (entries: { key: string; value: string; category: string }[]) => request('/settings', { method: 'PUT', body: JSON.stringify({ entries }) }),

  // Ratio Configs
  getRatioConfigs: () => request<RatioConfig[]>('/ratio-configs'),
  createRatioConfig: (data: Record<string, unknown>) => request<RatioConfig>('/ratio-configs', { method: 'POST', body: JSON.stringify(data) }),
  deleteRatioConfig: (id: string) => request(`/ratio-configs/${id}`, { method: 'DELETE' }),

  // MikroTik
  executeMikrotik: (routerId: string, command: string) => request<{ success: boolean; data?: unknown[]; error?: string }>('/mikrotik/execute', { method: 'POST', body: JSON.stringify({ router_id: routerId, command }) }),
  getPppoeSecrets: (routerId: string) => request<{ success: boolean; data: MikrotikPppoeUser[]; error?: string }>(`/mikrotik/${routerId}/pppoe-secrets`),
  getHotspotUsers: (routerId: string) => request<{ success: boolean; data: MikrotikHotspotUser[]; error?: string }>(`/mikrotik/${routerId}/hotspot-users`),
  getPppoeActive: (routerId: string) => request<{ success: boolean; data: MikrotikActiveConnection[]; error?: string }>(`/mikrotik/${routerId}/pppoe-active`),
  getHotspotActive: (routerId: string) => request<{ success: boolean; data: MikrotikActiveConnection[]; error?: string }>(`/mikrotik/${routerId}/hotspot-active`),
  syncPppoe: (routerId: string) => request<{ success: boolean; synced: number; updated: number; total: number; active: number; error?: string }>(`/mikrotik/${routerId}/sync-pppoe`, { method: 'POST' }),
  syncHotspot: (routerId: string) => request<{ success: boolean; synced: number; updated: number; total: number; active: number; error?: string }>(`/mikrotik/${routerId}/sync-hotspot`, { method: 'POST' }),
  addPppoeUser: (routerId: string, data: Record<string, unknown>) => request<{ success: boolean; error?: string }>(`/mikrotik/${routerId}/add-pppoe`, { method: 'POST', body: JSON.stringify(data) }),
  togglePppoeUser: (routerId: string, name: string, action: 'enable' | 'disable') => request<{ success: boolean; error?: string }>(`/mikrotik/${routerId}/toggle-pppoe`, { method: 'POST', body: JSON.stringify({ name, action }) }),
  removePppoeUser: (routerId: string, name: string) => request<{ success: boolean; error?: string }>(`/mikrotik/${routerId}/remove-pppoe`, { method: 'POST', body: JSON.stringify({ name }) }),
  getSystemResources: (routerId: string) => request<{ success: boolean; data?: MikrotikSystemResource; error?: string }>(`/mikrotik/${routerId}/system-resources`),
  getInterfaces: (routerId: string) => request<{ success: boolean; data: MikrotikInterface[]; error?: string }>(`/mikrotik/${routerId}/interfaces`),
  getInterfaceTraffic: (routerId: string, iface?: string) => request<{ success: boolean; data: MikrotikInterface[]; timestamp: number; error?: string }>(`/mikrotik/${routerId}/interface-traffic${iface ? `?interface=${encodeURIComponent(iface)}` : ''}`),
  getPppoeConnections: (routerId: string) => request<{ success: boolean; data: MikrotikPppoeConnection[]; total: number; active: number; error?: string }>(`/mikrotik/${routerId}/pppoe-connections`),
};

// Import types for the API client
import type { Profile, Package, MikrotikRouter, Customer, Invoice, Payment, Olt, OntDevice, Odp, OdpPort, CableRoute, Asset, Alert, Setting, RatioConfig, MikrotikPppoeUser, MikrotikHotspotUser, MikrotikActiveConnection, MikrotikSystemResource, MikrotikInterface, MikrotikPppoeConnection } from '@/types';
