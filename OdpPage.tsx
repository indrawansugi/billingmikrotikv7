import { useEffect, useState } from 'react';
import { Plus, Pencil, Trash2, Search, Users, Wifi, WifiOff, Power, PowerOff, Eye, RefreshCw, CheckCircle2, XCircle } from 'lucide-react';
import { api } from '@/lib/api';
import type { Customer, Package, MikrotikRouter } from '@/types';
import Card from '@/components/ui/Card';
import Button from '@/components/ui/Button';
import Badge from '@/components/ui/Badge';
import Modal from '@/components/ui/Modal';
import { Field, Input, Select, Textarea } from '@/components/ui/Field';
import { formatCurrency, generateCustomerCode, formatDate } from '@/lib/utils';

export default function Customers() {
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [packages, setPackages] = useState<Package[]>([]);
  const [routers, setRouters] = useState<MikrotikRouter[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Customer | null>(null);

  const [syncing, setSyncing] = useState(false);
  const [syncMsg, setSyncMsg] = useState<string | null>(null);

  const emptyForm = {
    customer_code: '', name: '', phone: '', email: '', address: '',
    latitude: '', longitude: '', package_id: '', router_id: '',
    pppoe_username: '', pppoe_password: '', service_type: 'pppoe',
    status: 'active', install_date: '', billing_day: '1', notes: '',
  };
  const [form, setForm] = useState(emptyForm);

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    const [custData, pkgData, routerData] = await Promise.all([
      api.getCustomers(),
      api.getPackages(),
      api.getRouters(),
    ]);
    const allCustomers = custData as Customer[];
    const allPackages = pkgData as Package[];
    const allRouters = routerData as MikrotikRouter[];

    // Enrich customers with package and router relations
    const enriched = allCustomers.map((c) => ({
      ...c,
      package: allPackages.find((p) => p.id === c.package_id) ?? undefined,
      router: allRouters.find((r) => r.id === c.router_id) ?? undefined,
    }));

    setCustomers(enriched.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()));
    setPackages(allPackages.filter((p) => p.is_active));
    setRouters(allRouters.filter((r) => r.is_active));
    setLoading(false);
  };

  const filtered = customers.filter((c) => {
    const matchSearch = !search ||
      c.name.toLowerCase().includes(search.toLowerCase()) ||
      c.customer_code.toLowerCase().includes(search.toLowerCase()) ||
      (c.phone ?? '').includes(search);
    const matchStatus = statusFilter === 'all' || c.status === statusFilter;
    return matchSearch && matchStatus;
  });

  const openAdd = () => {
    setEditing(null);
    setForm({ ...emptyForm, customer_code: generateCustomerCode() });
    setModalOpen(true);
  };

  const openEdit = (c: Customer) => {
    setEditing(c);
    setForm({
      customer_code: c.customer_code, name: c.name, phone: c.phone ?? '', email: c.email ?? '',
      address: c.address ?? '', latitude: c.latitude?.toString() ?? '', longitude: c.longitude?.toString() ?? '',
      package_id: c.package_id ?? '', router_id: c.router_id ?? '',
      pppoe_username: c.pppoe_username ?? '', pppoe_password: c.pppoe_password ?? '',
      service_type: c.service_type, status: c.status,
      install_date: c.install_date ?? '', billing_day: String(c.billing_day), notes: c.notes ?? '',
    });
    setModalOpen(true);
  };

  const handleSave = async () => {
    const payload = {
      customer_code: form.customer_code,
      name: form.name,
      phone: form.phone || null,
      email: form.email || null,
      address: form.address || null,
      latitude: form.latitude ? parseFloat(form.latitude) : null,
      longitude: form.longitude ? parseFloat(form.longitude) : null,
      package_id: form.package_id || null,
      router_id: form.router_id || null,
      pppoe_username: form.pppoe_username || null,
      pppoe_password: form.pppoe_password || null,
      service_type: form.service_type,
      status: form.status,
      install_date: form.install_date || null,
      billing_day: parseInt(form.billing_day) || 1,
      notes: form.notes || null,
    };

    if (editing) {
      await api.updateCustomer(editing.id, payload);
    } else {
      await api.createCustomer(payload);
    }
    setModalOpen(false);
    fetchData();
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Hapus pelanggan ini? Semua tagihan terkait juga akan dihapus.')) return;
    await api.deleteCustomer(id);
    fetchData();
  };

  const toggleStatus = async (c: Customer, status: Customer['status']) => {
    await api.updateCustomer(c.id, { status });
    fetchData();
  };

  const statusBadge = (status: string) => {
    const map: Record<string, { color: 'green' | 'red' | 'yellow' | 'blue' | 'gray'; label: string }> = {
      active: { color: 'green', label: 'Aktif' },
      online: { color: 'blue', label: 'Online' },
      offline: { color: 'red', label: 'Offline' },
      suspended: { color: 'yellow', label: 'Suspend' },
      isolir: { color: 'orange' as 'yellow', label: 'Isolir' },
    };
    const cfg = map[status] ?? { color: 'gray' as const, label: status };
    return <Badge color={cfg.color}>{cfg.label}</Badge>;
  };

  const syncFromMikrotik = async () => {
    if (routers.length === 0) {
      setSyncMsg('Belum ada router MikroTik aktif. Tambahkan router di halaman MikroTik Router.');
      return;
    }
    setSyncing(true);
    setSyncMsg(null);
    try {
      let totalSynced = 0, totalUpdated = 0;
      for (const r of routers) {
        const res = await api.syncPppoe(r.id);
        if (res.success) {
          totalSynced += res.synced || 0;
          totalUpdated += res.updated || 0;
        }
      }
      setSyncMsg(`Sinkronisasi selesai: ${totalSynced} pelanggan baru, ${totalUpdated} diperbarui`);
      fetchData();
    } catch {
      setSyncMsg('Gagal sinkronisasi dengan MikroTik');
    }
    setSyncing(false);
    setTimeout(() => setSyncMsg(null), 5000);
  };

  if (loading) {
    return <div className="flex h-full items-center justify-center"><div className="animate-spin rounded-full h-10 w-10 border-4 border-blue-600 border-t-transparent" /></div>;
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Pelanggan</h1>
          <p className="text-sm text-slate-500">{customers.length} pelanggan terdaftar</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={syncFromMikrotik} disabled={syncing}>
            <RefreshCw className={`h-4 w-4 ${syncing ? 'animate-spin' : ''}`} /> {syncing ? 'Sinkron...' : 'Sync MikroTik'}
          </Button>
          <Button onClick={openAdd}><Plus className="h-4 w-4" /> Tambah Pelanggan</Button>
        </div>
      </div>

      {syncMsg && (
        <div className={`flex items-center gap-2 rounded-lg px-4 py-3 text-sm ${syncMsg.includes('Gagal') ? 'bg-red-50 text-red-700' : 'bg-green-50 text-green-700'}`}>
          {syncMsg.includes('Gagal') ? <XCircle className="h-4 w-4" /> : <CheckCircle2 className="h-4 w-4" />}
          {syncMsg}
        </div>
      )}

      <Card className="p-4">
        <div className="flex flex-col gap-3 sm:flex-row">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Cari nama, kode, atau telepon..." className="pl-9" />
          </div>
          <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="sm:w-48">
            <option value="all">Semua Status</option>
            <option value="active">Aktif</option>
            <option value="online">Online</option>
            <option value="offline">Offline</option>
            <option value="suspended">Suspend</option>
            <option value="isolir">Isolir</option>
          </Select>
        </div>
      </Card>

      <Card>
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-left text-xs font-semibold uppercase text-slate-500">
                <th className="px-4 py-3">Kode</th>
                <th className="px-4 py-3">Nama</th>
                <th className="px-4 py-3">Paket</th>
                <th className="px-4 py-3">PPPoE</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Pasang</th>
                <th className="px-4 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <tr><td colSpan={7} className="px-4 py-12 text-center text-sm text-slate-500">Tidak ada pelanggan</td></tr>
              ) : filtered.map((c) => (
                <tr key={c.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 text-sm font-medium text-slate-900">{c.customer_code}</td>
                  <td className="px-4 py-3">
                    <div className="text-sm font-medium text-slate-900">{c.name}</div>
                    <div className="text-xs text-slate-500">{c.phone ?? '-'}</div>
                  </td>
                  <td className="px-4 py-3 text-sm text-slate-600">
                    {c.package ? `${c.package.name} - ${formatCurrency(c.package.price)}` : '-'}
                  </td>
                  <td className="px-4 py-3 text-sm text-slate-600">{c.pppoe_username ?? '-'}</td>
                  <td className="px-4 py-3">{statusBadge(c.status)}</td>
                  <td className="px-4 py-3 text-sm text-slate-600">{c.install_date ? formatDate(c.install_date) : '-'}</td>
                  <td className="px-4 py-3">
                    <div className="flex justify-end gap-1">
                      {c.status === 'active' || c.status === 'online' ? (
                        <button onClick={() => toggleStatus(c, 'isolir')} className="rounded p-1.5 text-orange-500 hover:bg-orange-50" title="Isolir">
                          <PowerOff className="h-4 w-4" />
                        </button>
                      ) : (
                        <button onClick={() => toggleStatus(c, 'active')} className="rounded p-1.5 text-green-500 hover:bg-green-50" title="Aktifkan">
                          <Power className="h-4 w-4" />
                        </button>
                      )}
                      <button onClick={() => openEdit(c)} className="rounded p-1.5 text-slate-500 hover:bg-slate-100" title="Edit">
                        <Pencil className="h-4 w-4" />
                      </button>
                      <button onClick={() => handleDelete(c.id)} className="rounded p-1.5 text-red-500 hover:bg-red-50" title="Hapus">
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editing ? 'Edit Pelanggan' : 'Tambah Pelanggan'} size="lg">
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <Field label="Kode Pelanggan" required>
              <Input value={form.customer_code} onChange={(e) => setForm({ ...form, customer_code: e.target.value })} />
            </Field>
            <Field label="Nama" required>
              <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Telepon">
              <Input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
            </Field>
            <Field label="Email">
              <Input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
            </Field>
          </div>
          <Field label="Alamat">
            <Textarea value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} rows={2} />
          </Field>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Latitude">
              <Input value={form.latitude} onChange={(e) => setForm({ ...form, latitude: e.target.value })} placeholder="-6.2" />
            </Field>
            <Field label="Longitude">
              <Input value={form.longitude} onChange={(e) => setForm({ ...form, longitude: e.target.value })} placeholder="106.8" />
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Paket">
              <Select value={form.package_id} onChange={(e) => setForm({ ...form, package_id: e.target.value })}>
                <option value="">Pilih paket</option>
                {packages.map((p) => (
                  <option key={p.id} value={p.id}>{p.name} - {formatCurrency(p.price)}</option>
                ))}
              </Select>
            </Field>
            <Field label="Router MikroTik">
              <Select value={form.router_id} onChange={(e) => setForm({ ...form, router_id: e.target.value })}>
                <option value="">Pilih router</option>
                {routers.map((r) => (
                  <option key={r.id} value={r.id}>{r.name}</option>
                ))}
              </Select>
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <Field label="PPPoE Username">
              <Input value={form.pppoe_username} onChange={(e) => setForm({ ...form, pppoe_username: e.target.value })} />
            </Field>
            <Field label="PPPoE Password">
              <Input value={form.pppoe_password} onChange={(e) => setForm({ ...form, pppoe_password: e.target.value })} />
            </Field>
          </div>
          <div className="grid grid-cols-3 gap-4">
            <Field label="Tipe Layanan">
              <Select value={form.service_type} onChange={(e) => setForm({ ...form, service_type: e.target.value })}>
                <option value="pppoe">PPPoE</option>
                <option value="hotspot">Hotspot</option>
              </Select>
            </Field>
            <Field label="Status">
              <Select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
                <option value="active">Aktif</option>
                <option value="online">Online</option>
                <option value="offline">Offline</option>
                <option value="suspended">Suspend</option>
                <option value="isolir">Isolir</option>
              </Select>
            </Field>
            <Field label="Tanggal Pasang">
              <Input type="date" value={form.install_date} onChange={(e) => setForm({ ...form, install_date: e.target.value })} />
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Hari Tagihan">
              <Input type="number" min="1" max="28" value={form.billing_day} onChange={(e) => setForm({ ...form, billing_day: e.target.value })} />
            </Field>
          </div>
          <Field label="Catatan">
            <Textarea value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} rows={2} />
          </Field>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setModalOpen(false)}>Batal</Button>
            <Button onClick={handleSave}>{editing ? 'Simpan' : 'Tambah'}</Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
