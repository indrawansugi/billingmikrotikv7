import { useEffect, useState } from 'react';
import { Plus, Pencil, Trash2, Cable, ArrowRight } from 'lucide-react';
import { api } from '@/lib/api';
import type { CableRoute, Olt, Odp } from '@/types';
import Card from '@/components/ui/Card';
import Button from '@/components/ui/Button';
import Badge from '@/components/ui/Badge';
import Modal from '@/components/ui/Modal';
import { Field, Input, Select, Textarea } from '@/components/ui/Field';
import { formatNumber } from '@/lib/utils';

export default function CableRoutes() {
  const [routes, setRoutes] = useState<CableRoute[]>([]);
  const [olts, setOlts] = useState<Olt[]>([]);
  const [odps, setOdps] = useState<Odp[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<CableRoute | null>(null);

  const emptyForm = {
    name: '', from_type: 'olt', from_id: '', to_type: 'odp', to_id: '',
    cable_type: 'fiber', core_count: '4', length: '', attenuation: '', is_active: true,
  };
  const [form, setForm] = useState(emptyForm);

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    const [routeData, oltData, odpData] = await Promise.all([
      api.getCableRoutes(),
      api.getOlts(),
      api.getOdp(),
    ]);
    setRoutes((routeData as CableRoute[]).sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()));
    setOlts(oltData as Olt[]);
    setOdps(odpData as Odp[]);
    setLoading(false);
  };

  const getName = (type: string, id: string) => {
    if (type === 'olt') return olts.find((o) => o.id === id)?.name ?? 'Unknown OLT';
    if (type === 'odp') return odps.find((o) => o.id === id)?.name ?? 'Unknown ODP';
    return id;
  };

  const openAdd = () => {
    setEditing(null);
    setForm(emptyForm);
    setModalOpen(true);
  };

  const openEdit = (route: CableRoute) => {
    setEditing(route);
    setForm({
      name: route.name, from_type: route.from_type, from_id: route.from_id,
      to_type: route.to_type, to_id: route.to_id, cable_type: route.cable_type,
      core_count: String(route.core_count), length: route.length?.toString() ?? '',
      attenuation: route.attenuation?.toString() ?? '', is_active: route.is_active,
    });
    setModalOpen(true);
  };

  const handleSave = async () => {
    const payload = {
      name: form.name, from_type: form.from_type, from_id: form.from_id,
      to_type: form.to_type, to_id: form.to_id, cable_type: form.cable_type,
      core_count: parseInt(form.core_count) || 4,
      length: form.length ? parseFloat(form.length) : null,
      attenuation: form.attenuation ? parseFloat(form.attenuation) : null,
      is_active: form.is_active,
    };
    if (editing) {
      await api.updateCableRoute(editing.id, payload);
    } else {
      await api.createCableRoute(payload);
    }
    setModalOpen(false);
    fetchData();
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Hapus jalur kabel ini?')) return;
    await api.deleteCableRoute(id);
    fetchData();
  };

  const cableTypeBadge = (type: string) => {
    const map: Record<string, { color: 'blue' | 'orange' | 'purple'; label: string }> = {
      fiber: { color: 'blue', label: 'Fiber' },
      copper: { color: 'orange', label: 'Copper' },
      wireless: { color: 'purple', label: 'Wireless' },
    };
    const cfg = map[type] ?? { color: 'gray' as const, label: type };
    return <Badge color={cfg.color}>{cfg.label}</Badge>;
  };

  if (loading) {
    return <div className="flex h-full items-center justify-center"><div className="animate-spin rounded-full h-10 w-10 border-4 border-blue-600 border-t-transparent" /></div>;
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Jalur Kabel</h1>
          <p className="text-sm text-slate-500">Kelola jalur kabel antar perangkat jaringan</p>
        </div>
        <Button onClick={openAdd}><Plus className="h-4 w-4" /> Tambah Jalur</Button>
      </div>

      {routes.length === 0 ? (
        <Card className="p-12 text-center">
          <Cable className="mx-auto h-12 w-12 text-slate-300" />
          <p className="mt-4 text-slate-500">Belum ada jalur kabel. Tambahkan jalur pertama Anda.</p>
        </Card>
      ) : (
        <Card>
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-left text-xs font-semibold uppercase text-slate-500">
                  <th className="px-4 py-3">Nama</th>
                  <th className="px-4 py-3">Dari</th>
                  <th className="px-4 py-3">Ke</th>
                  <th className="px-4 py-3">Tipe</th>
                  <th className="px-4 py-3">Core</th>
                  <th className="px-4 py-3">Panjang (m)</th>
                  <th className="px-4 py-3">Redaman (dB)</th>
                  <th className="px-4 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {routes.map((route) => (
                  <tr key={route.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 text-sm font-medium text-slate-900">{route.name}</td>
                    <td className="px-4 py-3 text-sm text-slate-600">
                      <div className="flex items-center gap-1">
                        <Badge color="gray">{route.from_type.toUpperCase()}</Badge>
                        <span>{getName(route.from_type, route.from_id)}</span>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-sm text-slate-600">
                      <div className="flex items-center gap-1">
                        <ArrowRight className="h-3 w-3 text-slate-400" />
                        <Badge color="gray">{route.to_type.toUpperCase()}</Badge>
                        <span>{getName(route.to_type, route.to_id)}</span>
                      </div>
                    </td>
                    <td className="px-4 py-3">{cableTypeBadge(route.cable_type)}</td>
                    <td className="px-4 py-3 text-sm text-slate-600">{route.core_count}</td>
                    <td className="px-4 py-3 text-sm text-slate-600">{route.length !== null ? formatNumber(route.length, 1) : '-'}</td>
                    <td className="px-4 py-3 text-sm text-slate-600">{route.attenuation !== null ? formatNumber(route.attenuation, 2) : '-'}</td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end gap-1">
                        <button onClick={() => openEdit(route)} className="rounded p-1.5 text-slate-500 hover:bg-slate-100"><Pencil className="h-4 w-4" /></button>
                        <button onClick={() => handleDelete(route.id)} className="rounded p-1.5 text-red-500 hover:bg-red-50"><Trash2 className="h-4 w-4" /></button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editing ? 'Edit Jalur Kabel' : 'Tambah Jalur Kabel'}>
        <div className="space-y-4">
          <Field label="Nama Jalur" required>
            <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Jalur OLT-1 ke ODP-001" />
          </Field>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Tipe Sumber" required>
              <Select value={form.from_type} onChange={(e) => setForm({ ...form, from_type: e.target.value, from_id: '' })}>
                <option value="olt">OLT</option>
                <option value="odp">ODP</option>
                <option value="pop">POP</option>
                <option value="customer">Pelanggan</option>
              </Select>
            </Field>
            <Field label="Sumber" required>
              <Select value={form.from_id} onChange={(e) => setForm({ ...form, from_id: e.target.value })}>
                <option value="">Pilih sumber</option>
                {form.from_type === 'olt' && olts.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
                {form.from_type === 'odp' && odps.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
              </Select>
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Tipe Tujuan" required>
              <Select value={form.to_type} onChange={(e) => setForm({ ...form, to_type: e.target.value, to_id: '' })}>
                <option value="olt">OLT</option>
                <option value="odp">ODP</option>
                <option value="pop">POP</option>
                <option value="customer">Pelanggan</option>
              </Select>
            </Field>
            <Field label="Tujuan" required>
              <Select value={form.to_id} onChange={(e) => setForm({ ...form, to_id: e.target.value })}>
                <option value="">Pilih tujuan</option>
                {form.to_type === 'olt' && olts.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
                {form.to_type === 'odp' && odps.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
              </Select>
            </Field>
          </div>
          <div className="grid grid-cols-3 gap-4">
            <Field label="Tipe Kabel">
              <Select value={form.cable_type} onChange={(e) => setForm({ ...form, cable_type: e.target.value })}>
                <option value="fiber">Fiber</option>
                <option value="copper">Copper</option>
                <option value="wireless">Wireless</option>
              </Select>
            </Field>
            <Field label="Jumlah Core">
              <Input type="number" value={form.core_count} onChange={(e) => setForm({ ...form, core_count: e.target.value })} />
            </Field>
            <Field label="Panjang (m)">
              <Input type="number" step="0.1" value={form.length} onChange={(e) => setForm({ ...form, length: e.target.value })} />
            </Field>
          </div>
          <Field label="Redaman (dB)">
            <Input type="number" step="0.01" value={form.attenuation} onChange={(e) => setForm({ ...form, attenuation: e.target.value })} />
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
