import { useEffect, useState } from 'react';
import { Plus, Pencil, Trash2, Network, Activity, Gauge, RefreshCw, AlertTriangle, Search, CheckCircle2, XCircle } from 'lucide-react';
import { api } from '@/lib/api';
import type { Olt, OntDevice, Customer } from '@/types';
import Card from '@/components/ui/Card';
import Button from '@/components/ui/Button';
import Badge from '@/components/ui/Badge';
import Modal from '@/components/ui/Modal';
import { Field, Input, Select, Textarea } from '@/components/ui/Field';
import { formatNumber, formatDateTime } from '@/lib/utils';

export default function Olts() {
  const [olts, setOlts] = useState<Olt[]>([]);
  const [onts, setOnts] = useState<OntDevice[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [ontModalOpen, setOntModalOpen] = useState(false);
  const [editingOlt, setEditingOlt] = useState<Olt | null>(null);
  const [editingOnt, setEditingOnt] = useState<OntDevice | null>(null);
  const [selectedOlt, setSelectedOlt] = useState<string>('all');
  const [readingOlt, setReadingOlt] = useState<string | null>(null);
  const [discoveringOlt, setDiscoveringOlt] = useState<string | null>(null);
  const [toast, setToast] = useState<{ msg: string; type: 'success' | 'error' } | null>(null);

  const showToast = (msg: string, type: 'success' | 'error' = 'success') => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 4000);
  };

  const BRANDS: Record<string, string> = {
    huawei: 'Huawei', zte: 'ZTE', fiberhome: 'Fiberhome', 'c-data': 'C-Data', vsol: 'VSOL GPON', 'vsol-epon': 'VSOL EPON', bdcom: 'BDCOM', other: 'Lainnya',
  };

  const emptyOltForm = {
    name: '', brand: 'huawei', model: '', host: '', snmp_community: 'public',
    ip_address: '', port_count: '4', latitude: '', longitude: '', location: '', is_active: true,
  };
  const [oltForm, setOltForm] = useState(emptyOltForm);

  const emptyOntForm = {
    olt_id: '', olt_port: '1', ont_id: '', serial_number: '', customer_id: '',
    rx_power: '', tx_power: '', temperature: '', status: 'online', distance: '',
  };
  const [ontForm, setOntForm] = useState(emptyOntForm);

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    const [oltData, ontData, custData] = await Promise.all([
      api.getOlts(),
      api.getOnts(),
      api.getCustomers(),
    ]);
    const allOlts = oltData as Olt[];
    const allOnts = ontData as OntDevice[];
    const allCustomers = custData as Customer[];

    // Enrich ONTs with OLT and customer relations
    const enrichedOnts = allOnts.map((o) => ({
      ...o,
      olt: allOlts.find((olt) => olt.id === o.olt_id) ?? undefined,
      customer: allCustomers.find((c) => c.id === o.customer_id) ?? undefined,
    }));

    setOlts(allOlts.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()));
    setOnts(enrichedOnts);
    setCustomers(allCustomers.sort((a, b) => a.name.localeCompare(b.name)));
    setLoading(false);
  };

  const openAddOlt = () => {
    setEditingOlt(null);
    setOltForm(emptyOltForm);
    setModalOpen(true);
  };

  const openEditOlt = (olt: Olt) => {
    setEditingOlt(olt);
    setOltForm({
      name: olt.name, brand: olt.brand, model: olt.model ?? '', host: olt.host ?? '',
      snmp_community: olt.snmp_community, ip_address: olt.ip_address ?? '',
      port_count: String(olt.port_count), latitude: olt.latitude?.toString() ?? '',
      longitude: olt.longitude?.toString() ?? '', location: olt.location ?? '', is_active: olt.is_active,
    });
    setModalOpen(true);
  };

  const handleSaveOlt = async () => {
    const payload = {
      name: oltForm.name, brand: oltForm.brand, model: oltForm.model || null,
      host: oltForm.host || null, snmp_community: oltForm.snmp_community,
      ip_address: oltForm.ip_address || null, port_count: parseInt(oltForm.port_count) || 4,
      latitude: oltForm.latitude ? parseFloat(oltForm.latitude) : null,
      longitude: oltForm.longitude ? parseFloat(oltForm.longitude) : null,
      location: oltForm.location || null, is_active: oltForm.is_active,
    };
    if (editingOlt) {
      await api.updateOlt(editingOlt.id, payload);
    } else {
      await api.createOlt(payload);
    }
    setModalOpen(false);
    fetchData();
  };

  const handleDeleteOlt = async (id: string) => {
    if (!confirm('Hapus OLT ini? Semua ONT terkait akan ikut terhapus.')) return;
    await api.deleteOlt(id);
    fetchData();
  };

  // ONT management
  const openAddOnt = (oltId?: string) => {
    setEditingOnt(null);
    setOntForm({ ...emptyOntForm, olt_id: oltId ?? '' });
    setOntModalOpen(true);
  };

  const openEditOnt = (ont: OntDevice) => {
    setEditingOnt(ont);
    setOntForm({
      olt_id: ont.olt_id, olt_port: String(ont.olt_port), ont_id: ont.ont_id,
      serial_number: ont.serial_number ?? '', customer_id: ont.customer_id ?? '',
      rx_power: ont.rx_power?.toString() ?? '', tx_power: ont.tx_power?.toString() ?? '',
      temperature: ont.temperature?.toString() ?? '', status: ont.status,
      distance: ont.distance?.toString() ?? '',
    });
    setOntModalOpen(true);
  };

  const handleSaveOnt = async () => {
    const payload = {
      olt_id: ontForm.olt_id, olt_port: parseInt(ontForm.olt_port) || 1,
      ont_id: ontForm.ont_id, serial_number: ontForm.serial_number || null,
      customer_id: ontForm.customer_id || null,
      rx_power: ontForm.rx_power ? parseFloat(ontForm.rx_power) : null,
      tx_power: ontForm.tx_power ? parseFloat(ontForm.tx_power) : null,
      temperature: ontForm.temperature ? parseFloat(ontForm.temperature) : null,
      status: ontForm.status,
      distance: ontForm.distance ? parseFloat(ontForm.distance) : null,
    };
    if (editingOnt) {
      await api.updateOnt(editingOnt.id, payload);
    } else {
      await api.createOnt(payload);
    }
    setOntModalOpen(false);
    fetchData();
  };

  const handleDeleteOnt = async (id: string) => {
    if (!confirm('Hapus ONT ini?')) return;
    await api.deleteOnt(id);
    fetchData();
  };

  const readOlt = async (olt: Olt) => {
    setReadingOlt(olt.id);
    try {
      const result = await api.readOlt(olt.id);
      fetchData();
      showToast(result.message, result.snmp ? 'success' : 'error');
    } catch (err) {
      console.error('Read OLT error:', err);
      showToast('Gagal membaca redaman OLT', 'error');
    }
    setReadingOlt(null);
  };

  const discoverOnts = async (olt: Olt) => {
    setDiscoveringOlt(olt.id);
    try {
      const result = await api.discoverOnts(olt.id);
      fetchData();
      showToast(result.message, result.snmp ? 'success' : 'error');
    } catch (err) {
      console.error('Discover ONTs error:', err);
      showToast('Gagal menemukan ONT', 'error');
    }
    setDiscoveringOlt(null);
  };

  const filteredOnts = selectedOlt === 'all' ? onts : onts.filter((o) => o.olt_id === selectedOlt);

  const getRxColor = (rx: number | null) => {
    if (rx === null) return 'gray';
    if (rx > -20) return 'green';
    if (rx > -25) return 'yellow';
    return 'red';
  };

  if (loading) {
    return <div className="flex h-full items-center justify-center"><div className="animate-spin rounded-full h-10 w-10 border-4 border-blue-600 border-t-transparent" /></div>;
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">OLT Management</h1>
          <p className="text-sm text-slate-500">Monitor perangkat OLT dan redaman ONT</p>
        </div>
        <Button onClick={openAddOlt}><Plus className="h-4 w-4" /> Tambah OLT</Button>
      </div>

      {/* OLT Cards */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {olts.length === 0 ? (
          <Card className="col-span-full p-12 text-center">
            <Network className="mx-auto h-12 w-12 text-slate-300" />
            <p className="mt-4 text-slate-500">Belum ada OLT. Tambahkan OLT pertama Anda.</p>
          </Card>
        ) : olts.map((olt) => {
          const oltOnts = onts.filter((o) => o.olt_id === olt.id);
          const highAttenuation = oltOnts.filter((o) => o.rx_power !== null && o.rx_power < -25).length;
          const onlineOnts = oltOnts.filter((o) => o.status === 'online').length;
          return (
            <Card key={olt.id} className="p-5">
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-3">
                  <div className={`flex h-11 w-11 items-center justify-center rounded-xl ${olt.is_active ? 'bg-blue-50 text-blue-600' : 'bg-slate-100 text-slate-400'}`}>
                    <Network className="h-6 w-6" />
                  </div>
                  <div>
                    <h3 className="font-semibold text-slate-900">{olt.name}</h3>
                    <p className="text-xs text-slate-500">{BRANDS[olt.brand] ?? olt.brand} {olt.model} - {olt.port_count} port</p>
                  </div>
                </div>
                <Badge color={olt.is_active ? 'green' : 'gray'}>{olt.is_active ? 'Aktif' : 'Nonaktif'}</Badge>
              </div>

              <div className="mt-4 grid grid-cols-3 gap-2 text-center">
                <div className="rounded-lg bg-slate-50 p-2">
                  <p className="text-lg font-bold text-slate-900">{oltOnts.length}</p>
                  <p className="text-xs text-slate-500">Total ONT</p>
                </div>
                <div className="rounded-lg bg-green-50 p-2">
                  <p className="text-lg font-bold text-green-600">{onlineOnts}</p>
                  <p className="text-xs text-slate-500">Online</p>
                </div>
                <div className="rounded-lg bg-red-50 p-2">
                  <p className="text-lg font-bold text-red-600">{highAttenuation}</p>
                  <p className="text-xs text-slate-500">Redaman Tinggi</p>
                </div>
              </div>

              {olt.ip_address && (
                <p className="mt-3 text-xs text-slate-500">IP: {olt.ip_address}</p>
              )}

              <div className="mt-4 flex flex-wrap gap-2">
                <Button variant="outline" size="sm" onClick={() => readOlt(olt)} disabled={readingOlt === olt.id}>
                  <RefreshCw className={`h-4 w-4 ${readingOlt === olt.id ? 'animate-spin' : ''}`} /> Baca Redaman
                </Button>
                <Button variant="outline" size="sm" onClick={() => discoverOnts(olt)} disabled={discoveringOlt === olt.id}>
                  <Search className={`h-4 w-4 ${discoveringOlt === olt.id ? 'animate-spin' : ''}`} /> Cari ONT
                </Button>
                <Button variant="ghost" size="sm" onClick={() => openAddOnt(olt.id)}>+ ONT</Button>
                <Button variant="ghost" size="sm" onClick={() => openEditOlt(olt)}><Pencil className="h-4 w-4" /></Button>
                <Button variant="ghost" size="sm" onClick={() => handleDeleteOlt(olt.id)}><Trash2 className="h-4 w-4 text-red-500" /></Button>
              </div>
            </Card>
          );
        })}
      </div>

      {/* ONT Table */}
      <Card>
        <div className="flex flex-col gap-3 border-b border-slate-200 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2">
            <Activity className="h-5 w-5 text-blue-600" />
            <h3 className="text-base font-semibold text-slate-900">Daftar ONT</h3>
            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600">{filteredOnts.length}</span>
          </div>
          <Select value={selectedOlt} onChange={(e) => setSelectedOlt(e.target.value)} className="w-full sm:w-48">
            <option value="all">Semua OLT</option>
            {olts.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
          </Select>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-left text-xs font-semibold uppercase text-slate-500">
                <th className="px-4 py-3">ONT ID</th>
                <th className="px-4 py-3">OLT</th>
                <th className="px-4 py-3">Port</th>
                <th className="px-4 py-3">Pelanggan</th>
                <th className="px-4 py-3">Redaman (dBm)</th>
                <th className="px-4 py-3">TX (dBm)</th>
                <th className="px-4 py-3">Jarak (km)</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Terakhir Dilihat</th>
                <th className="px-4 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredOnts.length === 0 ? (
                <tr><td colSpan={10} className="px-4 py-12 text-center text-sm text-slate-500">Tidak ada ONT</td></tr>
              ) : filteredOnts.map((ont) => (
                <tr key={ont.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 text-sm font-medium text-slate-900">{ont.ont_id}</td>
                  <td className="px-4 py-3 text-sm text-slate-600">{ont.olt?.name ?? '-'}</td>
                  <td className="px-4 py-3 text-sm text-slate-600">{ont.olt_port}</td>
                  <td className="px-4 py-3 text-sm text-slate-600">{ont.customer?.name ?? '-'}</td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <Gauge className="h-4 w-4 text-slate-400" />
                      <Badge color={getRxColor(ont.rx_power)}>
                        {ont.rx_power !== null ? `${formatNumber(ont.rx_power, 2)} dBm` : '-'}
                      </Badge>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-sm text-slate-600">{ont.tx_power !== null ? `${formatNumber(ont.tx_power, 2)}` : '-'}</td>
                  <td className="px-4 py-3 text-sm text-slate-600">{ont.distance !== null ? `${formatNumber(ont.distance, 2)}` : '-'}</td>
                  <td className="px-4 py-3">
                    <Badge color={ont.status === 'online' ? 'green' : ont.status === 'los' ? 'red' : 'gray'}>
                      {ont.status === 'online' ? 'Online' : ont.status === 'los' ? 'LOS' : ont.status === 'offline' ? 'Offline' : 'Dying'}
                    </Badge>
                  </td>
                  <td className="px-4 py-3 text-xs text-slate-500">{ont.last_seen ? formatDateTime(ont.last_seen) : '-'}</td>
                  <td className="px-4 py-3">
                    <div className="flex justify-end gap-1">
                      <button onClick={() => openEditOnt(ont)} className="rounded p-1.5 text-slate-500 hover:bg-slate-100"><Pencil className="h-4 w-4" /></button>
                      <button onClick={() => handleDeleteOnt(ont.id)} className="rounded p-1.5 text-red-500 hover:bg-red-50"><Trash2 className="h-4 w-4" /></button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Toast */}
      {toast && (
        <div className={`fixed bottom-6 right-6 z-50 flex items-center gap-3 rounded-xl border px-4 py-3 shadow-lg ${toast.type === 'success' ? 'border-green-200 bg-green-50 text-green-800' : 'border-red-200 bg-red-50 text-red-800'}`}>
          {toast.type === 'success' ? <CheckCircle2 className="h-5 w-5 text-green-600" /> : <XCircle className="h-5 w-5 text-red-600" />}
          <span className="text-sm font-medium">{toast.msg}</span>
        </div>
      )}

      {/* OLT Modal */}
      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editingOlt ? 'Edit OLT' : 'Tambah OLT'} size="lg">
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <Field label="Nama OLT" required>
              <Input value={oltForm.name} onChange={(e) => setOltForm({ ...oltForm, name: e.target.value })} />
            </Field>
            <Field label="Brand" required>
              <Select value={oltForm.brand} onChange={(e) => setOltForm({ ...oltForm, brand: e.target.value })}>
                <option value="huawei">Huawei</option>
                <option value="zte">ZTE</option>
                <option value="fiberhome">Fiberhome</option>
                <option value="c-data">C-Data</option>
                <option value="vsol">VSOL GPON</option>
                <option value="vsol-epon">VSOL EPON (V1600D-MINI)</option>
                <option value="bdcom">BDCOM</option>
                <option value="other">Lainnya</option>
              </Select>
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Model">
              <Input value={oltForm.model} onChange={(e) => setOltForm({ ...oltForm, model: e.target.value })} />
            </Field>
            <Field label="Jumlah Port" required>
              <Input type="number" value={oltForm.port_count} onChange={(e) => setOltForm({ ...oltForm, port_count: e.target.value })} />
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <Field label="IP Address">
              <Input value={oltForm.ip_address} onChange={(e) => setOltForm({ ...oltForm, ip_address: e.target.value })} placeholder="192.168.1.1" />
            </Field>
            <Field label="SNMP Community">
              <Input value={oltForm.snmp_community} onChange={(e) => setOltForm({ ...oltForm, snmp_community: e.target.value })} />
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Latitude">
              <Input value={oltForm.latitude} onChange={(e) => setOltForm({ ...oltForm, latitude: e.target.value })} />
            </Field>
            <Field label="Longitude">
              <Input value={oltForm.longitude} onChange={(e) => setOltForm({ ...oltForm, longitude: e.target.value })} />
            </Field>
          </div>
          <Field label="Lokasi">
            <Textarea value={oltForm.location} onChange={(e) => setOltForm({ ...oltForm, location: e.target.value })} rows={2} />
          </Field>
          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input type="checkbox" checked={oltForm.is_active} onChange={(e) => setOltForm({ ...oltForm, is_active: e.target.checked })} className="rounded" />
            OLT aktif
          </label>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setModalOpen(false)}>Batal</Button>
            <Button onClick={handleSaveOlt}>{editingOlt ? 'Simpan' : 'Tambah'}</Button>
          </div>
        </div>
      </Modal>

      {/* ONT Modal */}
      <Modal open={ontModalOpen} onClose={() => setOntModalOpen(false)} title={editingOnt ? 'Edit ONT' : 'Tambah ONT'}>
        <div className="space-y-4">
          <Field label="OLT" required>
            <Select value={ontForm.olt_id} onChange={(e) => setOntForm({ ...ontForm, olt_id: e.target.value })}>
              <option value="">Pilih OLT</option>
              {olts.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
            </Select>
          </Field>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Port OLT" required>
              <Input type="number" value={ontForm.olt_port} onChange={(e) => setOntForm({ ...ontForm, olt_port: e.target.value })} />
            </Field>
            <Field label="ONT ID" required>
              <Input value={ontForm.ont_id} onChange={(e) => setOntForm({ ...ontForm, ont_id: e.target.value })} />
            </Field>
          </div>
          <Field label="Serial Number">
            <Input value={ontForm.serial_number} onChange={(e) => setOntForm({ ...ontForm, serial_number: e.target.value })} />
          </Field>
          <Field label="Pelanggan">
            <Select value={ontForm.customer_id} onChange={(e) => setOntForm({ ...ontForm, customer_id: e.target.value })}>
              <option value="">Pilih pelanggan</option>
              {customers.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </Select>
          </Field>
          <div className="grid grid-cols-2 gap-4">
            <Field label="RX Power (dBm)">
              <Input type="number" step="0.01" value={ontForm.rx_power} onChange={(e) => setOntForm({ ...ontForm, rx_power: e.target.value })} placeholder="-20.5" />
            </Field>
            <Field label="TX Power (dBm)">
              <Input type="number" step="0.01" value={ontForm.tx_power} onChange={(e) => setOntForm({ ...ontForm, tx_power: e.target.value })} />
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Suhu (C)">
              <Input type="number" step="0.01" value={ontForm.temperature} onChange={(e) => setOntForm({ ...ontForm, temperature: e.target.value })} />
            </Field>
            <Field label="Jarak (km)">
              <Input type="number" step="0.01" value={ontForm.distance} onChange={(e) => setOntForm({ ...ontForm, distance: e.target.value })} />
            </Field>
          </div>
          <Field label="Status">
            <Select value={ontForm.status} onChange={(e) => setOntForm({ ...ontForm, status: e.target.value })}>
              <option value="online">Online</option>
              <option value="offline">Offline</option>
              <option value="los">LOS</option>
              <option value="dying_gasp">Dying Gasp</option>
            </Select>
          </Field>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setOntModalOpen(false)}>Batal</Button>
            <Button onClick={handleSaveOnt}>{editingOnt ? 'Simpan' : 'Tambah'}</Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
