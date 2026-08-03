import { useEffect, useState } from 'react';
import { Plus, Pencil, Trash2, Package as PackageIcon } from 'lucide-react';
import { api } from '@/lib/api';
import type { Package } from '@/types';
import Card from '@/components/ui/Card';
import Button from '@/components/ui/Button';
import Badge from '@/components/ui/Badge';
import Modal from '@/components/ui/Modal';
import { Field, Input, Select, Textarea } from '@/components/ui/Field';
import { formatCurrency } from '@/lib/utils';

export default function Packages() {
  const [packages, setPackages] = useState<Package[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Package | null>(null);

  const emptyForm = { name: '', description: '', speed_up: '10', speed_down: '10', price: '0', type: 'pppoe', is_active: true };
  const [form, setForm] = useState(emptyForm);

  useEffect(() => {
    fetchPackages();
  }, []);

  const fetchPackages = async () => {
    const data = await api.getPackages();
    setPackages((data as Package[]).sort((a, b) => a.price - b.price));
    setLoading(false);
  };

  const openAdd = () => {
    setEditing(null);
    setForm(emptyForm);
    setModalOpen(true);
  };

  const openEdit = (pkg: Package) => {
    setEditing(pkg);
    setForm({
      name: pkg.name, description: pkg.description ?? '', speed_up: String(pkg.speed_up),
      speed_down: String(pkg.speed_down), price: String(pkg.price), type: pkg.type, is_active: pkg.is_active,
    });
    setModalOpen(true);
  };

  const handleSave = async () => {
    const payload = {
      name: form.name, description: form.description || null,
      speed_up: parseInt(form.speed_up) || 10, speed_down: parseInt(form.speed_down) || 10,
      price: parseFloat(form.price) || 0, type: form.type, is_active: form.is_active,
    };
    if (editing) {
      await api.updatePackage(editing.id, payload);
    } else {
      await api.createPackage(payload);
    }
    setModalOpen(false);
    fetchPackages();
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Hapus paket ini?')) return;
    await api.deletePackage(id);
    fetchPackages();
  };

  if (loading) {
    return <div className="flex h-full items-center justify-center"><div className="animate-spin rounded-full h-10 w-10 border-4 border-blue-600 border-t-transparent" /></div>;
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Paket Internet</h1>
          <p className="text-sm text-slate-500">Kelola paket layanan internet</p>
        </div>
        <Button onClick={openAdd}><Plus className="h-4 w-4" /> Tambah Paket</Button>
      </div>

      {packages.length === 0 ? (
        <Card className="p-12 text-center">
          <PackageIcon className="mx-auto h-12 w-12 text-slate-300" />
          <p className="mt-4 text-slate-500">Belum ada paket. Tambahkan paket pertama Anda.</p>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {packages.map((pkg) => (
            <Card key={pkg.id} className="p-5">
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-3">
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
                    <PackageIcon className="h-6 w-6" />
                  </div>
                  <div>
                    <h3 className="font-semibold text-slate-900">{pkg.name}</h3>
                    <Badge color={pkg.type === 'pppoe' ? 'blue' : 'purple'}>{pkg.type.toUpperCase()}</Badge>
                  </div>
                </div>
                <Badge color={pkg.is_active ? 'green' : 'gray'}>{pkg.is_active ? 'Aktif' : 'Nonaktif'}</Badge>
              </div>

              <div className="mt-4 space-y-1.5 text-sm">
                <div className="flex justify-between"><span className="text-slate-500">Kecepatan</span><span className="font-medium text-slate-900">{pkg.speed_up}/{pkg.speed_down} Mbps</span></div>
                <div className="flex justify-between"><span className="text-slate-500">Harga</span><span className="font-bold text-blue-600">{formatCurrency(pkg.price)}</span></div>
              </div>

              {pkg.description && <p className="mt-3 text-xs text-slate-500">{pkg.description}</p>}

              <div className="mt-4 flex gap-2">
                <Button variant="ghost" size="sm" onClick={() => openEdit(pkg)}><Pencil className="h-4 w-4" /></Button>
                <Button variant="ghost" size="sm" onClick={() => handleDelete(pkg.id)}><Trash2 className="h-4 w-4 text-red-500" /></Button>
              </div>
            </Card>
          ))}
        </div>
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editing ? 'Edit Paket' : 'Tambah Paket'}>
        <div className="space-y-4">
          <Field label="Nama Paket" required>
            <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Paket 10 Mbps" />
          </Field>
          <Field label="Deskripsi">
            <Textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} rows={2} />
          </Field>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Speed Up (Mbps)" required>
              <Input type="number" value={form.speed_up} onChange={(e) => setForm({ ...form, speed_up: e.target.value })} />
            </Field>
            <Field label="Speed Down (Mbps)" required>
              <Input type="number" value={form.speed_down} onChange={(e) => setForm({ ...form, speed_down: e.target.value })} />
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Harga (Rp)" required>
              <Input type="number" value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} />
            </Field>
            <Field label="Tipe">
              <Select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })}>
                <option value="pppoe">PPPoE</option>
                <option value="hotspot">Hotspot</option>
              </Select>
            </Field>
          </div>
          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input type="checkbox" checked={form.is_active} onChange={(e) => setForm({ ...form, is_active: e.target.checked })} className="rounded" />
            Paket aktif
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setModalOpen(false)}>Batal</Button>
            <Button onClick={handleSave}>{editing ? 'Simpan' : 'Tambah'}</Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
