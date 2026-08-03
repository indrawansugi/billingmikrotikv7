import { useEffect, useState } from 'react';
import { Router as RouterIcon, Plus, Pencil, Trash2, RefreshCw, Power, Activity, Wifi, Download, Users, Zap, X, Lock, Globe } from 'lucide-react';
import { api } from '@/lib/api';
import type { MikrotikRouter, MikrotikPppoeUser, MikrotikHotspotUser, MikrotikActiveConnection } from '@/types';
import Card from '@/components/ui/Card';
import Button from '@/components/ui/Button';
import Badge from '@/components/ui/Badge';
import Modal from '@/components/ui/Modal';
import { Field, Input } from '@/components/ui/Field';
import { formatDateTime } from '@/lib/utils';

export default function Routers() {
  const [routers, setRouters] = useState<MikrotikRouter[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<MikrotikRouter | null>(null);
  const [testing, setTesting] = useState<string | null>(null);
  const [testResult, setTestResult] = useState<Record<string, string>>({});
  const [syncing, setSyncing] = useState<string | null>(null);
  const [syncResult, setSyncResult] = useState<Record<string, string>>({});
  const [syncModal, setSyncModal] = useState<{ router: MikrotikRouter; type: 'pppoe' | 'hotspot' } | null>(null);
  const [syncData, setSyncData] = useState<{ pppoe: MikrotikPppoeUser[]; hotspot: MikrotikHotspotUser[]; active: MikrotikActiveConnection[] } | null>(null);
  const [syncLoading, setSyncLoading] = useState(false);

  const [form, setForm] = useState({
    name: '', host: '', api_port: '8728', username: 'admin', password: '', is_active: true, use_ssl: false,
  });

  useEffect(() => {
    fetchRouters();
  }, []);

  const fetchRouters = async () => {
    const data = await api.getRouters();
    setRouters(data as MikrotikRouter[]);
    setLoading(false);
  };

  const openAdd = () => {
    setEditing(null);
    setForm({ name: '', host: '', api_port: '8728', username: 'admin', password: '', is_active: true, use_ssl: false });
    setModalOpen(true);
  };

  const openEdit = (router: MikrotikRouter) => {
    setEditing(router);
    setForm({
      name: router.name, host: router.host, api_port: String(router.api_port),
      username: router.username, password: router.password, is_active: router.is_active, use_ssl: router.use_ssl,
    });
    setModalOpen(true);
  };

  const handleSave = async () => {
    const payload = {
      name: form.name, host: form.host, api_port: parseInt(form.api_port),
      username: form.username, password: form.password, is_active: form.is_active, use_ssl: form.use_ssl,
    };
    if (editing) {
      await api.updateRouter(editing.id, payload);
    } else {
      await api.createRouter(payload);
    }
    setModalOpen(false);
    fetchRouters();
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Hapus router ini?')) return;
    await api.deleteRouter(id);
    fetchRouters();
  };

  const testConnection = async (router: MikrotikRouter) => {
    setTesting(router.id);
    setTestResult({ ...testResult, [router.id]: 'Menguji...' });
    try {
      const res = await api.testRouter(router.id);
      if (res.success) {
        setTestResult({ ...testResult, [router.id]: `Terhubung - ${res.identity || 'OK'}${res.version ? ' (RouterOS ' + res.version + ')' : ''}` });
        fetchRouters();
      } else {
        setTestResult({ ...testResult, [router.id]: `Gagal: ${res.error ?? 'unknown'}` });
      }
    } catch {
      setTestResult({ ...testResult, [router.id]: 'Gagal: network error' });
    }
    setTesting(null);
  };

  const openSyncModal = async (router: MikrotikRouter, type: 'pppoe' | 'hotspot') => {
    setSyncModal({ router, type });
    setSyncData(null);
    setSyncLoading(true);
    try {
      const [pppoeRes, hotspotRes, activePppoeRes, activeHotspotRes] = await Promise.all([
        api.getPppoeSecrets(router.id),
        api.getHotspotUsers(router.id),
        api.getPppoeActive(router.id),
        api.getHotspotActive(router.id),
      ]);
      setSyncData({
        pppoe: pppoeRes.success ? pppoeRes.data : [],
        hotspot: hotspotRes.success ? hotspotRes.data : [],
        active: [...(activePppoeRes.success ? activePppoeRes.data : []), ...(activeHotspotRes.success ? activeHotspotRes.data : [])],
      });
    } catch {
      setSyncData({ pppoe: [], hotspot: [], active: [] });
    }
    setSyncLoading(false);
  };

  const doSync = async () => {
    if (!syncModal) return;
    setSyncing(syncModal.router.id);
    setSyncResult({ ...syncResult, [syncModal.router.id]: 'Sinkronisasi...' });
    try {
      const res = syncModal.type === 'pppoe'
        ? await api.syncPppoe(syncModal.router.id)
        : await api.syncHotspot(syncModal.router.id);
      if (res.success) {
        setSyncResult({ ...syncResult, [syncModal.router.id]: `Berhasil! ${res.synced} baru, ${res.updated} diperbarui, ${res.active} aktif` });
      } else {
        setSyncResult({ ...syncResult, [syncModal.router.id]: `Gagal: ${res.error}` });
      }
    } catch {
      setSyncResult({ ...syncResult, [syncModal.router.id]: 'Gagal: network error' });
    }
    setSyncing(null);
  };

  if (loading) {
    return <div className="flex h-full items-center justify-center"><div className="animate-spin rounded-full h-10 w-10 border-4 border-blue-600 border-t-transparent" /></div>;
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">MikroTik Router</h1>
          <p className="text-sm text-slate-500">Kelola koneksi router MikroTik via API</p>
        </div>
        <Button onClick={openAdd}><Plus className="h-4 w-4" /> Tambah Router</Button>
      </div>

      {routers.length === 0 ? (
        <Card className="p-12 text-center">
          <RouterIcon className="mx-auto h-12 w-12 text-slate-300" />
          <p className="mt-4 text-slate-500">Belum ada router. Tambahkan router MikroTik pertama Anda.</p>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {routers.map((router) => (
            <Card key={router.id} className="p-5">
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-3">
                  <div className={`flex h-11 w-11 items-center justify-center rounded-xl ${router.is_active ? 'bg-blue-50 text-blue-600' : 'bg-slate-100 text-slate-400'}`}>
                    <RouterIcon className="h-6 w-6" />
                  </div>
                  <div>
                    <h3 className="font-semibold text-slate-900">{router.name}</h3>
                    <p className="text-xs text-slate-500">{router.host}:{router.api_port}</p>
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  {router.use_ssl && (
                    <Badge color="blue"><Lock className="h-3 w-3 mr-0.5" />SSL</Badge>
                  )}
                  {router.ros_version && (
                    <Badge color="purple">v{router.ros_version}</Badge>
                  )}
                  <Badge color={router.is_active ? 'green' : 'gray'}>
                    {router.is_active ? 'Aktif' : 'Nonaktif'}
                  </Badge>
                </div>
              </div>

              <div className="mt-4 space-y-1.5 text-sm">
                <div className="flex justify-between">
                  <span className="text-slate-500">User</span>
                  <span className="font-medium text-slate-700">{router.username}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Terakhir Dilihat</span>
                  <span className="font-medium text-slate-700">{router.last_seen ? formatDateTime(router.last_seen) : '-'}</span>
                </div>
              </div>

              {testResult[router.id] && (
                <div className={`mt-3 rounded-lg px-3 py-2 text-xs ${testResult[router.id].startsWith('Terhubung') ? 'bg-green-50 text-green-700' : 'bg-red-50 text-red-700'}`}>
                  {testResult[router.id]}
                </div>
              )}

              {syncResult[router.id] && (
                <div className={`mt-2 rounded-lg px-3 py-2 text-xs ${syncResult[router.id].startsWith('Berhasil') ? 'bg-green-50 text-green-700' : 'bg-red-50 text-red-700'}`}>
                  {syncResult[router.id]}
                </div>
              )}

              <div className="mt-4 flex flex-wrap gap-2">
                <Button variant="outline" size="sm" onClick={() => testConnection(router)} disabled={testing === router.id}>
                  <Wifi className="h-4 w-4" /> {testing === router.id ? 'Menguji...' : 'Test'}
                </Button>
                <Button variant="outline" size="sm" onClick={() => openSyncModal(router, 'pppoe')} disabled={syncing === router.id}>
                  <Users className="h-4 w-4" /> PPPoE
                </Button>
                <Button variant="outline" size="sm" onClick={() => openSyncModal(router, 'hotspot')} disabled={syncing === router.id}>
                  <Zap className="h-4 w-4" /> Hotspot
                </Button>
                <Button variant="ghost" size="sm" onClick={() => openEdit(router)}>
                  <Pencil className="h-4 w-4" />
                </Button>
                <Button variant="ghost" size="sm" onClick={() => handleDelete(router.id)}>
                  <Trash2 className="h-4 w-4 text-red-500" />
                </Button>
              </div>
            </Card>
          ))}
        </div>
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editing ? 'Edit Router' : 'Tambah Router MikroTik'}>
        <div className="space-y-4">
          <Field label="Nama Router" required>
            <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Router-1" />
          </Field>
          <Field label="Host / IP" required>
            <Input value={form.host} onChange={(e) => setForm({ ...form, host: e.target.value })} placeholder="192.168.1.1" />
          </Field>
          <div className="grid grid-cols-2 gap-4">
            <Field label="API Port" required>
              <Input type="number" value={form.api_port} onChange={(e) => setForm({ ...form, api_port: e.target.value })} />
            </Field>
            <Field label="Username" required>
              <Input value={form.username} onChange={(e) => setForm({ ...form, username: e.target.value })} />
            </Field>
          </div>
          <Field label="Password" required>
            <Input type="password" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
          </Field>
          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input type="checkbox" checked={form.use_ssl} onChange={(e) => { setForm({ ...form, use_ssl: e.target.checked, api_port: e.target.checked ? '8729' : '8728' }); }} className="rounded" />
            <Lock className="h-4 w-4 text-slate-400" />
            Gunakan API SSL (port 8729) - direkomendasikan untuk RouterOS v7
          </label>
          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input type="checkbox" checked={form.is_active} onChange={(e) => setForm({ ...form, is_active: e.target.checked })} className="rounded" />
            Router aktif
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setModalOpen(false)}>Batal</Button>
            <Button onClick={handleSave}>{editing ? 'Simpan' : 'Tambah'}</Button>
          </div>
        </div>
      </Modal>

      {/* Sync Modal */}
      <Modal open={!!syncModal} onClose={() => setSyncModal(null)} title={syncModal ? `MikroTik ${syncModal.type === 'pppoe' ? 'PPPoE' : 'Hotspot'} - ${syncModal.router.name}` : ''} size="xl">
        {syncLoading ? (
          <div className="flex h-40 items-center justify-center">
            <div className="animate-spin rounded-full h-10 w-10 border-4 border-blue-600 border-t-transparent" />
            <span className="ml-3 text-sm text-slate-500">Mengambil data dari router...</span>
          </div>
        ) : syncData ? (
          <div className="space-y-4">
            {syncData.pppoe.length === 0 && syncData.hotspot.length === 0 ? (
              <div className="rounded-lg bg-amber-50 p-4 text-sm text-amber-700">
                Tidak ada data dari router. Pastikan koneksi test berhasil dan ada user PPPoE/Hotspot di MikroTik.
              </div>
            ) : (
              <>
                <div className="flex items-center justify-between rounded-lg bg-blue-50 p-4">
                  <div className="text-sm text-blue-700">
                    <span className="font-semibold">{syncModal?.type === 'pppoe' ? syncData.pppoe.length : syncData.hotspot.length}</span> user ditemukan di MikroTik,
                    <span className="font-semibold"> {syncData.active.length}</span> sedang aktif/online
                  </div>
                  <Button size="sm" onClick={doSync} disabled={syncing === syncModal?.router.id}>
                    <Download className="h-4 w-4" /> {syncing === syncModal?.router.id ? 'Sinkronisasi...' : 'Sinkron ke Database'}
                  </Button>
                </div>

                {syncModal?.type === 'pppoe' ? (
                  <div className="overflow-x-auto">
                    <table className="w-full">
                      <thead>
                        <tr className="border-b border-slate-200 bg-slate-50 text-left text-xs font-semibold uppercase text-slate-500">
                          <th className="px-3 py-2">Username</th>
                          <th className="px-3 py-2">Password</th>
                          <th className="px-3 py-2">Profile</th>
                          <th className="px-3 py-2">Service</th>
                          <th className="px-3 py-2">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {syncData.pppoe.map((u) => {
                          const isActive = syncData.active.some((a) => a.name === u.name);
                          return (
                            <tr key={u.name} className="hover:bg-slate-50">
                              <td className="px-3 py-2 text-sm font-medium text-slate-900">{u.name}</td>
                              <td className="px-3 py-2 text-sm text-slate-600">{u.password}</td>
                              <td className="px-3 py-2 text-sm text-slate-600">{u.profile || '-'}</td>
                              <td className="px-3 py-2 text-sm text-slate-600">{u.service}</td>
                              <td className="px-3 py-2">
                                {u.disabled ? (
                                  <Badge color="red">Disabled</Badge>
                                ) : isActive ? (
                                  <Badge color="green">Online</Badge>
                                ) : (
                                  <Badge color="gray">Offline</Badge>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full">
                      <thead>
                        <tr className="border-b border-slate-200 bg-slate-50 text-left text-xs font-semibold uppercase text-slate-500">
                          <th className="px-3 py-2">Username</th>
                          <th className="px-3 py-2">Password</th>
                          <th className="px-3 py-2">Profile</th>
                          <th className="px-3 py-2">Uptime</th>
                          <th className="px-3 py-2">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {syncData.hotspot.map((u) => {
                          const isActive = syncData.active.some((a) => a.user === u.name);
                          return (
                            <tr key={u.name} className="hover:bg-slate-50">
                              <td className="px-3 py-2 text-sm font-medium text-slate-900">{u.name}</td>
                              <td className="px-3 py-2 text-sm text-slate-600">{u.password}</td>
                              <td className="px-3 py-2 text-sm text-slate-600">{u.profile || '-'}</td>
                              <td className="px-3 py-2 text-sm text-slate-600">{u.uptime || '-'}</td>
                              <td className="px-3 py-2">
                                {u.disabled ? (
                                  <Badge color="red">Disabled</Badge>
                                ) : isActive ? (
                                  <Badge color="green">Online</Badge>
                                ) : (
                                  <Badge color="gray">Offline</Badge>
                                )}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </>
            )}
          </div>
        ) : null}
      </Modal>
    </div>
  );
}
