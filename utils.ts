import { useEffect, useState } from 'react';
import { Plus, Pencil, Trash2, Search, Package, Boxes } from 'lucide-react';
import { api } from '@/lib/api';
import type { Asset } from '@/types';
import Card from '@/components/ui/Card';
import Button from '@/components/ui/Button';
import Badge from '@/components/ui/Badge';
import Modal from '@/components/ui/Modal';
import { Field, Input, Select, Textarea } from '@/components/ui/Field';
import { formatCurrency, generateAssetCode, formatDate } from '@/lib/utils';

export default function Assets() {
  const [assets, setAssets] = useState<Asset[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Asset | null>(null);

  const emptyForm = {
    asset_code: '', name: '', category: 'other', brand: '', model: '', serial_number: '',
    quantity: '1', unit: 'unit', purchase_price: '0', purchase_date: '', location: '',
    assigned_to: '', condition: 'good', is_active: true,
  };
  const [form, setForm] = useState(emptyForm);

  useEffect(() => {
    fetchAssets();
  }, []);

  const fetchAssets = async () => {
    const data = await api.getAssets();
    setAssets((data as Asset[]).sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()));
    setLoading(false);
  };

  const filtered = assets.filter((a) => {
    const matchSearch = !search ||
      a.name.toLowerCase().includes(search.toLowerCase()) ||
      a.asset_code.toLowerCase().includes(search.toLowerCase()) ||
      (a.serial_number ?? '').toLowerCase().includes(search.toLowerCase());
    const matchCategory = categoryFilter === 'all' || a.category === categoryFilter;
    return matchSearch && matchCategory;
  });

  const openAdd = () => {
    setEditing(null);
    setForm({ ...emptyForm, asset_code: generateAssetCode() });
    setModalOpen(true);
  };

  const openEdit = (asset: Asset) => {
    setEditing(asset);
    setForm({
      asset_code: asset.asset_code, name: asset.name, category: asset.category,
      brand: asset.brand ?? '', model: asset.model ?? '', serial_number: asset.serial_number ?? '',
      quantity: String(asset.quantity), unit: asset.unit ?? 'unit', purchase_price: String(asset.purchase_price),
      purchase_date: asset.purchase_date ?? '', location: asset.location ?? '', assigned_to: asset.assigned_to ?? '',
      condition: asset.condition, is_active: asset.is_active,
    });
    setModalOpen(true);
  };

  const handleSave = async () => {
    const payload = {
      asset_code: form.asset_code, name: form.name, category: form.category,
      brand: form.brand || null, model: form.model || null, serial_number: form.serial_number || null,
      quantity: parseInt(form.quantity) || 1, unit: form.unit || null,
      purchase_price: parseFloat(form.purchase_price) || 0,
      purchase_date: form.purchase_date || null, location: form.location || null,
      assigned_to: form.assigned_to || null, condition: form.condition, is_active: form.is_active,
    };
    if (editing) {
      await api.updateAsset(editing.id, payload);
    } else {
      await api.createAsset(payload);
    }
    setModalOpen(false);
    fetchAssets();
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Hapus aset ini?')) return;
    await api.deleteAsset(id);
    fetchAssets();
  };

  const categoryLabels: Record<string, string> = {
    router: 'Router', olt: 'OLT', ont: 'ONT', fiber: 'Fiber', splitter: 'Splitter',
    closure: 'Closure', tool: 'Tool', vehicle: 'Kendaraan', other: 'Lainnya',
  };

  const conditionBadge = (cond: string) => {
    const map: Record<string, { color: 'green' | 'blue' | 'yellow' | 'red'; label: string }> = {
      new: { color: 'green', label: 'Baru' },
      good: { color: 'blue', label: 'Baik' },
      damaged: { color: 'yellow', label: 'Rusak' },
      broken: { color: 'red', label: 'Rusak Berat' },
    };
    const cfg = map[cond] ?? { color: 'gray' as const, label: cond };
    return <Badge color={cfg.color}>{cfg.label}</Badge>;
  };

  if (loading) {
    return <div className="flex h-full items-center justify-center"><div className="animate-spin rounded-full h-10 w-10 border-4 border-blue-600 border-t-transparent" /></div>;
  }

  const totalValue = assets.reduce((sum, a) => sum + Number(a.purchase_price) * a.quantity, 0);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Aset</h1>
          <p className="text-sm text-slate-500">Manajemen inventaris aset perusahaan</p>
        </div>
        <Button onClick={openAdd}><Plus className="h-4 w-4" /> Tambah Aset</Button>
      </div>

      <div className="grid grid-cols-3 gap-4">
        <Card className="p-5">
          <div className="flex items-center justify-between">
            <div><p className="text-sm text-slate-500">Total Aset</p><p className="mt-1 text-2xl font-bold text-slate-900">{assets.length}</p></div>
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-blue-50 text-blue-600"><Boxes className="h-6 w-6" /></div>
          </div>
        </Card>
        <Card className="p-5">
          <div className="flex items-center justify-between">
            <div><p className="text-sm text-slate-500">Total Unit</p><p className="mt-1 text-2xl font-bold text-slate-900">{assets.reduce((s, a) => s + a.quantity, 0)}</p></div>
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-teal-50 text-teal-600"><Package className="h-6 w-6" /></div>
          </div>
        </Card>
        <Card className="p-5">
          <div className="flex items-center justify-between">
            <div><p className="text-sm text-slate-500">Nilai Total</p><p className="mt-1 text-2xl font-bold text-slate-900">{formatCurrency(totalValue)}</p></div>
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600"><Package className="h-6 w-6" /></div>
          </div>
        </Card>
      </div>

      <Card className="p-4">
        <div className="flex flex-col gap-3 sm:flex-row">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Cari nama, kode, atau serial number..." className="pl-9" />
          </div>
          <Select value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)} className="sm:w-48">
            <option value="all">Semua Kategori</option>
            {Object.entries(categoryLabels).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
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
                <th className="px-4 py-3">Kategori</th>
                <th className="px-4 py-3">Qty</th>
                <th className="px-4 py-3">Lokasi</th>
                <th className="px-4 py-3">Kondisi</th>
                <th className="px-4 py-3">Nilai</th>
                <th className="px-4 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <tr><td colSpan={8} className="px-4 py-12 text-center text-sm text-slate-500">Tidak ada aset</td></tr>
              ) : filtered.map((asset) => (
                <tr key={asset.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 text-sm font-medium text-slate-900">{asset.asset_code}</td>
                  <td className="px-4 py-3">
                    <div className="text-sm font-medium text-slate-900">{asset.name}</div>
                    <div className="text-xs text-slate-500">{asset.brand} {asset.model}</div>
                  </td>
                  <td className="px-4 py-3"><Badge color="blue">{categoryLabels[asset.category] ?? asset.category}</Badge></td>
                  <td className="px-4 py-3 text-sm text-slate-600">{asset.quantity} {asset.unit ?? ''}</td>
                  <td className="px-4 py-3 text-sm text-slate-600">{asset.location ?? '-'}</td>
                  <td className="px-4 py-3">{conditionBadge(asset.condition)}</td>
                  <td className="px-4 py-3 text-sm font-medium text-slate-900">{formatCurrency(Number(asset.purchase_price) * asset.quantity)}</td>
                  <td className="px-4 py-3">
                    <div className="flex justify-end gap-1">
                      <button onClick={() => openEdit(asset)} className="rounded p-1.5 text-slate-500 hover:bg-slate-100"><Pencil className="h-4 w-4" /></button>
                      <button onClick={() => handleDelete(asset.id)} className="rounded p-1.5 text-red-500 hover:bg-red-50"><Trash2 className="h-4 w-4" /></button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editing ? 'Edit Aset' : 'Tambah Aset'} size="lg">
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <Field label="Kode Aset" required>
              <Input value={form.asset_code} onChange={(e) => setForm({ ...form, asset_code: e.target.value })} />
            </Field>
            <Field label="Nama" required>
              <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            </Field>
          </div>
          <div className="grid grid-cols-3 gap-4">
            <Field label="Kategori" required>
              <Select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
                {Object.entries(categoryLabels).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </Select>
            </Field>
            <Field label="Brand">
              <Input value={form.brand} onChange={(e) => setForm({ ...form, brand: e.target.value })} />
            </Field>
            <Field label="Model">
              <Input value={form.model} onChange={(e) => setForm({ ...form, model: e.target.value })} />
            </Field>
          </div>
          <div className="grid grid-cols-3 gap-4">
            <Field label="Serial Number">
              <Input value={form.serial_number} onChange={(e) => setForm({ ...form, serial_number: e.target.value })} />
            </Field>
            <Field label="Jumlah" required>
              <Input type="number" value={form.quantity} onChange={(e) => setForm({ ...form, quantity: e.target.value })} />
            </Field>
            <Field label="Satuan">
              <Input value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value })} />
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Harga Beli">
              <Input type="number" value={form.purchase_price} onChange={(e) => setForm({ ...form, purchase_price: e.target.value })} />
            </Field>
            <Field label="Tanggal Beli">
              <Input type="date" value={form.purchase_date} onChange={(e) => setForm({ ...form, purchase_date: e.target.value })} />
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Lokasi">
              <Input value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} />
            </Field>
            <Field label="Ditugaskan Ke">
              <Input value={form.assigned_to} onChange={(e) => setForm({ ...form, assigned_to: e.target.value })} />
            </Field>
          </div>
          <Field label="Kondisi">
            <Select value={form.condition} onChange={(e) => setForm({ ...form, condition: e.target.value })}>
              <option value="new">Baru</option>
              <option value="good">Baik</option>
              <option value="damaged">Rusak</option>
              <option value="broken">Rusak Berat</option>
            </Select>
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
