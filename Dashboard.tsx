import { useEffect, useState } from 'react';
import { Calculator, Plus, Trash2, Zap } from 'lucide-react';
import { api } from '@/lib/api';
import type { RatioConfig } from '@/types';
import Card from '@/components/ui/Card';
import Button from '@/components/ui/Button';
import Badge from '@/components/ui/Badge';
import Modal from '@/components/ui/Modal';
import { Field, Input, Select, Textarea } from '@/components/ui/Field';
import { formatNumber } from '@/lib/utils';

// Standard splitter loss values (dB)
const SPLITTER_LOSS: Record<string, number> = {
  '1:2': 3.5,
  '1:4': 7.0,
  '1:8': 10.5,
  '1:16': 14.0,
  '1:32': 17.5,
  '1:64': 21.0,
};

// Fiber attenuation per km (dB/km) at 1310nm
const FIBER_ATTENUATION = 0.35;

// Connector loss per connector (dB)
const CONNECTOR_LOSS = 0.5;

// Splice loss per splice (dB)
const SPLICE_LOSS = 0.1;

export default function RatioCalculator() {
  const [configs, setConfigs] = useState<RatioConfig[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({ name: '', split_ratio: '1:8', loss_db: '10.5', description: '' });

  // Calculator inputs
  const [calc, setCalc] = useState({
    txPower: '3',
    fiberLength: '5',
    splitterRatio: '1:8',
    connectors: '4',
    splices: '2',
    margin: '3',
  });

  const [result, setResult] = useState<{
    fiberLoss: number;
    splitterLoss: number;
    connectorLoss: number;
    spliceLoss: number;
    totalLoss: number;
    rxPower: number;
    isAcceptable: boolean;
  } | null>(null);

  const calculate = () => {
    const tx = parseFloat(calc.txPower) || 0;
    const length = parseFloat(calc.fiberLength) || 0;
    const splitterLoss = SPLITTER_LOSS[calc.splitterRatio] ?? 10.5;
    const connectors = parseInt(calc.connectors) || 0;
    const splices = parseInt(calc.splices) || 0;
    const margin = parseFloat(calc.margin) || 0;

    const fiberLoss = length * FIBER_ATTENUATION;
    const connectorLoss = connectors * CONNECTOR_LOSS;
    const spliceLoss = splices * SPLICE_LOSS;
    const totalLoss = fiberLoss + splitterLoss + connectorLoss + spliceLoss;
    const rxPower = tx - totalLoss - margin;
    const isAcceptable = rxPower > -27;

    setResult({ fiberLoss, splitterLoss, connectorLoss, spliceLoss, totalLoss, rxPower, isAcceptable });
  };

  const fetchConfigs = async () => {
    const data = await api.getRatioConfigs();
    setConfigs((data as RatioConfig[]).sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()));
  };

  useEffect(() => {
    fetchConfigs();
  }, []);

  const handleSave = async () => {
    await api.createRatioConfig({
      name: form.name,
      split_ratio: form.split_ratio,
      loss_db: parseFloat(form.loss_db) || 0,
      description: form.description || null,
    });
    setModalOpen(false);
    fetchConfigs();
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Hapus konfigurasi rasio ini?')) return;
    await api.deleteRatioConfig(id);
    fetchConfigs();
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Kalkulator Rasio Optik</h1>
        <p className="text-sm text-slate-500">Hitung redaman dan link budget jaringan GPON</p>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Calculator */}
        <Card>
          <div className="border-b border-slate-200 px-5 py-4">
            <div className="flex items-center gap-2">
              <Calculator className="h-5 w-5 text-blue-600" />
              <h3 className="text-base font-semibold text-slate-900">Link Budget Calculator</h3>
            </div>
          </div>
          <div className="space-y-4 p-5">
            <div className="grid grid-cols-2 gap-4">
              <Field label="TX Power OLT (dBm)" required>
                <Input type="number" step="0.1" value={calc.txPower} onChange={(e) => setCalc({ ...calc, txPower: e.target.value })} />
              </Field>
              <Field label="Panjang Fiber (km)" required>
                <Input type="number" step="0.1" value={calc.fiberLength} onChange={(e) => setCalc({ ...calc, fiberLength: e.target.value })} />
              </Field>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <Field label="Rasio Splitter" required>
                <Select value={calc.splitterRatio} onChange={(e) => setCalc({ ...calc, splitterRatio: e.target.value })}>
                  {Object.keys(SPLITTER_LOSS).map((r) => <option key={r} value={r}>{r} ({SPLITTER_LOSS[r]} dB)</option>)}
                </Select>
              </Field>
              <Field label="Jumlah Konektor">
                <Input type="number" value={calc.connectors} onChange={(e) => setCalc({ ...calc, connectors: e.target.value })} />
              </Field>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <Field label="Jumlah Splice">
                <Input type="number" value={calc.splices} onChange={(e) => setCalc({ ...calc, splices: e.target.value })} />
              </Field>
              <Field label="Margin (dB)">
                <Input type="number" step="0.1" value={calc.margin} onChange={(e) => setCalc({ ...calc, margin: e.target.value })} />
              </Field>
            </div>
            <Button onClick={calculate} className="w-full"><Zap className="h-4 w-4" /> Hitung Link Budget</Button>

            {result && (
              <div className="space-y-3 rounded-xl bg-slate-50 p-4">
                <h4 className="text-sm font-semibold text-slate-700">Hasil Perhitungan</h4>
                <div className="space-y-2 text-sm">
                  <div className="flex justify-between"><span className="text-slate-500">Loss Fiber ({calc.fiberLength} km x {FIBER_ATTENUATION} dB/km)</span><span className="font-medium text-slate-900">{formatNumber(result.fiberLoss, 2)} dB</span></div>
                  <div className="flex justify-between"><span className="text-slate-500">Loss Splitter ({calc.splitterRatio})</span><span className="font-medium text-slate-900">{formatNumber(result.splitterLoss, 2)} dB</span></div>
                  <div className="flex justify-between"><span className="text-slate-500">Loss Konektor ({calc.connectors} x {CONNECTOR_LOSS} dB)</span><span className="font-medium text-slate-900">{formatNumber(result.connectorLoss, 2)} dB</span></div>
                  <div className="flex justify-between"><span className="text-slate-500">Loss Splice ({calc.splices} x {SPLICE_LOSS} dB)</span><span className="font-medium text-slate-900">{formatNumber(result.spliceLoss, 2)} dB</span></div>
                  <div className="flex justify-between border-t border-slate-200 pt-2"><span className="font-semibold text-slate-700">Total Loss</span><span className="font-bold text-slate-900">{formatNumber(result.totalLoss, 2)} dB</span></div>
                  <div className="flex justify-between"><span className="font-semibold text-slate-700">RX Power di ONT</span><span className="font-bold text-blue-600">{formatNumber(result.rxPower, 2)} dBm</span></div>
                </div>
                <div className={`rounded-lg p-3 text-center text-sm font-medium ${result.isAcceptable ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}`}>
                  {result.isAcceptable ? 'Link Budget DAPAT DITERIMA (RX > -27 dBm)' : 'Link Budget TIDAK DAPAT DITERIMA (RX < -27 dBm)'}
                </div>
              </div>
            )}
          </div>
        </Card>

        {/* Saved configs */}
        <Card>
          <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
            <h3 className="text-base font-semibold text-slate-900">Konfigurasi Rasio Splitter</h3>
            <Button size="sm" onClick={() => setModalOpen(true)}><Plus className="h-4 w-4" /> Tambah</Button>
          </div>
          <div className="divide-y divide-slate-100">
            {configs.length === 0 ? (
              <p className="px-5 py-8 text-center text-sm text-slate-500">Belum ada konfigurasi tersimpan</p>
            ) : configs.map((cfg) => (
              <div key={cfg.id} className="flex items-center justify-between px-5 py-3">
                <div>
                  <p className="text-sm font-medium text-slate-900">{cfg.name}</p>
                  <p className="text-xs text-slate-500">{cfg.split_ratio} - {cfg.loss_db} dB</p>
                  {cfg.description && <p className="text-xs text-slate-400">{cfg.description}</p>}
                </div>
                <div className="flex items-center gap-2">
                  <Badge color="blue">{cfg.split_ratio}</Badge>
                  <button onClick={() => handleDelete(cfg.id)} className="rounded p-1.5 text-red-500 hover:bg-red-50"><Trash2 className="h-4 w-4" /></button>
                </div>
              </div>
            ))}
          </div>

          {/* Reference table */}
          <div className="border-t border-slate-200 p-5">
            <h4 className="mb-3 text-sm font-semibold text-slate-700">Tabel Referensi Loss Splitter</h4>
            <div className="grid grid-cols-3 gap-2">
              {Object.entries(SPLITTER_LOSS).map(([ratio, loss]) => (
                <div key={ratio} className="rounded-lg bg-slate-50 p-2 text-center">
                  <p className="text-sm font-bold text-slate-900">{ratio}</p>
                  <p className="text-xs text-slate-500">{loss} dB</p>
                </div>
              ))}
            </div>
            <div className="mt-3 space-y-1 text-xs text-slate-500">
              <p>Fiber attenuation: {FIBER_ATTENUATION} dB/km (1310nm)</p>
              <p>Connector loss: {CONNECTOR_LOSS} dB per konektor</p>
              <p>Splice loss: {SPLICE_LOSS} dB per sambungan</p>
              <p>Threshold RX power ONT: -27 dBm (min)</p>
            </div>
          </div>
        </Card>
      </div>

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Tambah Konfigurasi Rasio">
        <div className="space-y-4">
          <Field label="Nama" required>
            <Input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Splitter 1:8 Standard" />
          </Field>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Rasio" required>
              <Select value={form.split_ratio} onChange={(e) => setForm({ ...form, split_ratio: e.target.value, loss_db: String(SPLITTER_LOSS[e.target.value] ?? 0) })}>
                {Object.keys(SPLITTER_LOSS).map((r) => <option key={r} value={r}>{r}</option>)}
              </Select>
            </Field>
            <Field label="Loss (dB)" required>
              <Input type="number" step="0.1" value={form.loss_db} onChange={(e) => setForm({ ...form, loss_db: e.target.value })} />
            </Field>
          </div>
          <Field label="Deskripsi">
            <Textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} rows={2} />
          </Field>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setModalOpen(false)}>Batal</Button>
            <Button onClick={handleSave}>Simpan</Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
