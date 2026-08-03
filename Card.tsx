import { useEffect, useState } from 'react';
import { Plus, Pencil, Trash2, Boxes, MapPin, Grid3x3, ChevronRight, ArrowLeft } from 'lucide-react';
import { api } from '@/lib/api';
import type { Odp, OdpPort, Olt, Customer } from '@/types';
import Card from '@/components/ui/Card';
import Button from '@/components/ui/Button';
import Badge from '@/components/ui/Badge';
import Modal from '@/components/ui/Modal';
import { Field, Input, Select, Textarea } from '@/components/ui/Field';
import { formatNumber } from '@/lib/utils';

export default function OdpPage() {
  const [odps, setOdps] = useState<Odp[]>([]);
  const [olts, setOlts] = useState<Olt[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Odp | null>(null);
  const [selectedOdp, setSelectedOdp] = useState<Odp | null>(null);
  const [odpPorts, setOdpPorts] = useState<OdpPort[]>([]);
  const [portModalOpen, setPortModalOpen] = useState(false);
  const [editingPort, setEditingPort] = useState<OdpPort | null>(null);
  const [portForm, setPortForm] = useState({ port_number: '1', customer_id: '', status: 'available', rx_power: '', cable_length: '', notes: '' });

  const emptyForm = {
    odp_code: '', name: '', olt_id: '', olt_port: '1', latitude: '', longitude: '',
    location: '', port_count: '8', splitter_ratio: '1:8', is_active: true,
  };
  const [form, setForm] = useState(emptyForm);

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    const [odpData, oltData, custData] = await Promise.all([
      api.getOdp(),
      api.getOlts(),
      api.getCustomers(),
    ]);
    const allOdps = odpData as Odp[];
    const allOlts = oltData as Olt[];
    const allCustomers = custData as Customer[];

    // Enrich ODPs with OLT relation
    const enriched = allOdps.map((o) => ({
      ...o,
      olt: allOlts.find((olt) => olt.id === o.olt_id) ?? undefined,
    }));

    setOdps(enriched.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()));
    setOlts(allOlts.filter((o) => o.is_active));
    setCustomers(allCustomers.sort((a, b) => a.name.localeCompare(b.name)));
    setLoading(false);
  };

  const openAdd = () => {
    setEditing(null);
    setForm(emptyForm);
    setModalOpen(true);
  };

  const openEdit = (odp: Odp) => {
    setEditing(odp);
    setForm({
      odp_code: odp.odp_code, name: odp.name, olt_id: odp.olt_id ?? '', olt_port: String(odp.olt_port),
      latitude: odp.latitude?.toString() ?? '', longitude: odp.longitude?.toString() ?? '',
      location: odp.location ?? '', port_count: String(odp.port_count),
      splitter_ratio: odp.splitter_ratio, is_active: odp.is_active,
    });
    setModalOpen(true);
  };

  const handleSave = async () => {
    const payload = {
      odp_code: form.odp_code, name: form.name, olt_id: form.olt_id || null,
      olt_port: parseInt(form.olt_port) || 1,
      latitude: form.latitude ? parseFloat(form.latitude) : null,
      longitude: form.longitude ? parseFloat(form.longitude) : null,
      location: form.location || null, port_count: parseInt(form.port_count) || 8,
      splitter_ratio: form.splitter_ratio, is_active: form.is_active,
    };
    if (editing) {
      await api.updateOdp(editing.id, payload);
    } else {
      await api.createOdp(payload);
    }
    setModalOpen(false);
    fetchData();
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Hapus ODP ini? Semua port akan ikut terhapus.')) return;
    await api.deleteOdp(id);
    fetchData();
  };

  const openOdp = async (odp: Odp) => {
    setSelectedOdp(odp);
    const ports = await api.getOdpPorts(odp.id);
    // Enrich ports with customer relation
    const enrichedPorts = (ports as OdpPort[]).map((p) => ({
      ...p,
      customer: customers.find((c) => c.id === p.customer_id) ?? undefined,
    }));
    setOdpPorts(enrichedPorts);
  };

  const openEditPort = (port: OdpPort) => {
    setEditingPort(port);
    setPortForm({
      port_number: String(port.port_number), customer_id: port.customer_id ?? '',
      status: port.status, rx_power: port.rx_power?.toString() ?? '',
      cable_length: port.cable_length?.toString() ?? '', notes: port.notes ?? '',
    });
    setPortModalOpen(true);
  };

  const handleSavePort = async () => {
    if (!editingPort) return;
    const payload = {
      customer_id: portForm.customer_id || null,
      status: portForm.status,
      rx_power: portForm.rx_power ? parseFloat(portForm.rx_power) : null,
      cable_length: portForm.cable_length ? parseFloat(portForm.cable_length) : null,
      notes: portForm.notes || null,
    };
    await api.updateOdpPort(editingPort.id, payload);

    setPortModalOpen(false);
    if (selectedOdp) openOdp(selectedOdp);
    fetchData();
  };

  if (loading) {
    return <div className="flex h-full items-center justify-center"><div className="animate-spin rounded-full h-10 w-10 border-4 border-blue-600 border-t-transparent" /></div>;
  }

  if (selectedOdp) {
    return (
      <div className="space-y-6">
        <div className="flex items-center gap-3">
          <button onClick={() => setSelectedOdp(null)} className="rounded-lg p-2 text-slate-600 hover:bg-slate-100">
            <ArrowLeft className="h-5 w-5" />
          </button>
          <div>
            <h1 className="text-2xl font-bold text-slate-900">{selectedOdp.name}</h1>
            <p className="text-sm text-slate-500">{selectedOdp.odp_code} - Rasio {selectedOdp.splitter_ratio}</p>
          </div>
        </div>

        <div className="grid grid-cols-4 gap-4">
          <Card className="p-4 text-center">
            <p className="text-2xl font-bold text-slate-900">{selectedOdp.port_count}</p>
            <p className="text-xs text-slate-500">Total Port</p>
          </Card>
          <Card className="p-4 text-center">
            <p className="text-2xl font-bold text-green-600">{selectedOdp.used_ports}</p>
            <p className="text-xs text-slate-500">Terpakai</p>
          </Card>
          <Card className="p-4 text-center">
            <p className="text-2xl font-bold text-blue-600">{selectedOdp.port_count - selectedOdp.used_ports}</p>
            <p className="text-xs text-slate-500">Tersisa</p>
          </Card>
          <Card className="p-4 text-center">
            <p className="text-2xl font-bold text-slate-900">{selectedOdp.splitter_ratio}</p>
            <p className="text-xs text-slate-500">Splitter</p>
          </Card>
        </div>

        <Card>
          <div className="border-b border-slate-200 px-5 py-4">
            <h3 className="text-base font-semibold text-slate-900">Port ODP</h3>
          </div>
          <div className="grid grid-cols-2 gap-3 p-5 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8">
            {odpPorts.map((port) => (
              <button
                key={port.id}
                onClick={() => openEditPort(port)}
                className={`flex flex-col items-center gap-1 rounded-xl border p-3 transition-colors hover:shadow-md ${
                  port.status === 'used' ? 'border-green-200 bg-green-50' :
                  port.status === 'dead' ? 'border-red-200 bg-red-50' :
                  'border-slate-200 bg-slate-50'
                }`}
              >
                <Grid3x3 className={`h-5 w-5 ${
                  port.status === 'used' ? 'text-green-600' :
                  port.status === 'dead' ? 'text-red-600' : 'text-slate-400'
                }`} />
                <span className="text-sm font-semibold text-slate-900">Port {port.port_number}</span>
                <Badge color={port.status === 'used' ? 'green' : port.status === 'dead' ? 'red' : 'gray'}>
                  {port.status === 'used' ? 'Terpakai' : port.status === 'dead' ? 'Mati' : 'Tersedia'}
                </Badge>
                {port.customer && <span className="text-xs text-slate-500 truncate w-full text-center">{port.customer.name}</span>}
              </button>
            ))}
          </div>
        </Card>

        <Modal open={portModalOpen} onClose={() => setPortModalOpen(false)} title={`Edit Port ${editingPort?.port_number}`}>
          <div className="space-y-4">
            <Field label="Status">
              <Select value={portForm.status} onChange={(e) => setPortForm({ ...portForm, status: e.target.value })}>
                <option value="available">Tersedia</option>
                <option value="used">Terpakai</option>
                <option value="dead">Mati</option>
              </Select>
            </Field>
            <Field label="Pelanggan">
              <Select value={portForm.customer_id} onChange={(e) => setPortForm({ ...portForm, customer_id: e.target.value })}>
                <option value="">Tidak ada</option>
                {customers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </Select>
            </Field>
            <div className="grid grid-cols-2 gap-4">
              <Field label="RX Power (dBm)">
                <Input type="number" step="0.01" value={portForm.rx_power} onChange={(e) => setPortForm({ ...portForm, rx_power: e.target.value })} />
              </Field>
              <Field label="Panjang Kabel (m)">
                <Input type="number" step="0.01" value={portForm.cable_length} onChange={(e) => setPortForm({ ...portForm, cable_length: e.target.value })} />
              </Field>
            </div>
            <Field label="Catatan">
              <Textarea value={portForm.notes} onChange={(e) => setPortForm({ ...portForm, notes: e.target.value })} rows={2} />
            </Field>
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="secondary" onClick={() => setPortModalOpen(false)}>Batal</Button>
              <Button onClick={handleSavePort}>Simpan</Button>
            </div>
          </div>
        </Modal>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">ODP Management</h1>
          <p className="text-sm text-slate-500">Kelola Optical Distribution Point</p>
        </div>
        <Button onClick={openAdd}><Plus className="h-4 w-4" /> Tambah ODP</Button>
      </div>

      {odps.length === 0 ? (
        <Card className="p-12 text-center">
          <Boxes className="mx-auto h-12 w-12 text-slate-300" />
          <p className="mt-4 text-slate-500">Belum ada ODP. Tambahkan ODP pertama Anda.</p>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {odps.map((odp) => {
            const available = odp.port_count - odp.used_ports;
            const usagePercent = odp.port_count > 0 ? (odp.used_ports / odp.port_count) * 100 : 0;
            return (
              <Card key={odp.id} className="p-5">
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-3">
                    <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-teal-50 text-teal-600">
                      <Boxes className="h-6 w-6" />
                    </div>
                    <div>
                      <h3 className="font-semibold text-slate-900">{odp.name}</h3>
                      <p className="text-xs text-slate-500">{odp.odp_code}</p>
                    </div>
                  </div>
                  <Badge color={odp.is_active ? 'green' : 'gray'}>{odp.is_active ? 'Aktif' : 'Nonaktif'}</Badge>
                </div>

                <div className="mt-4 space-y-2">
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-slate-500">Splitter</span>
                    <span className="font-medium text-slate-900">{odp.splitter_ratio}</span>
                  </div>
                  <div className="flex items-center justify-between text-sm">
                    <span className="text-slate-500">OLT</span>
                    <span className="font-medium text-slate-900">{odp.olt?.name ?? '-'}</span>
                  </div>
                  {odp.location && (
                    <div className="flex items-center gap-1 text-xs text-slate-500">
                      <MapPin className="h-3 w-3" /> {odp.location}
                    </div>
                  )}
                </div>

                <div className="mt-4">
                  <div className="flex justify-between text-xs text-slate-500">
                    <span>Port terpakai: {odp.used_ports}/{odp.port_count}</span>
                    <span>Tersisa: {available}</span>
                  </div>
                  <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                    <div className={`h-full rounded-full ${usagePercent > 80 ? 'bg-red-500' : usagePercent > 50 ? 'bg-yellow-500' : 'bg-green-500'}`} style={{ width: `${usagePercent}%` }} />
                  </div>
                </div>

                <div className="mt-4 flex gap-2">
                  <Button variant="outline" size="sm" onClick={() => openOdp(odp)}>Lihat Port <ChevronRight className="h-4 w-4" /></Button>
                  <Button variant="ghost" size="sm" onClick={() => openEdit(odp)}><Pencil className="h-4 w-4" /></Button>
                  <Button variant="ghost" size="sm" onClick={() => handleDelete(odp.id)}><Trash2 className="h-4 w-4 text-red-500" /></Button>
                </div>
              </Card>
            );
          })}
        </div>
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editing ? 'Edit ODP' : 'Tambah ODP'}>
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <Field label="Kode ODP" required>
              <Input value={form.odp_code} onChange={(e) => setForm({ ...form, odp_code: e.target.value })} placeholder="ODP-001" />
            </Field>
            <Field label="Nama" required>
              <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <Field label="OLT">
              <Select value={form.olt_id} onChange={(e) => setForm({ ...form, olt_id: e.target.value })}>
                <option value="">Pilih OLT</option>
                {olts.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
              </Select>
            </Field>
            <Field label="Port OLT">
              <Input type="number" value={form.olt_port} onChange={(e) => setForm({ ...form, olt_port: e.target.value })} />
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Jumlah Port" required>
              <Input type="number" value={form.port_count} onChange={(e) => setForm({ ...form, port_count: e.target.value })} />
            </Field>
            <Field label="Rasio Splitter" required>
              <Select value={form.splitter_ratio} onChange={(e) => setForm({ ...form, splitter_ratio: e.target.value })}>
                <option value="1:2">1:2</option>
                <option value="1:4">1:4</option>
                <option value="1:8">1:8</option>
                <option value="1:16">1:16</option>
                <option value="1:32">1:32</option>
                <option value="1:64">1:64</option>
              </Select>
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Latitude">
              <Input value={form.latitude} onChange={(e) => setForm({ ...form, latitude: e.target.value })} />
            </Field>
            <Field label="Longitude">
              <Input value={form.longitude} onChange={(e) => setForm({ ...form, longitude: e.target.value })} />
            </Field>
          </div>
          <Field label="Lokasi">
            <Textarea value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} rows={2} />
          </Field>
          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input type="checkbox" checked={form.is_active} onChange={(e) => setForm({ ...form, is_active: e.target.checked })} className="rounded" />
            ODP aktif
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
