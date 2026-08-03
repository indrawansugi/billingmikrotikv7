import { useEffect, useState } from 'react';
import { Plus, Pencil, Trash2, Search, FileText, CheckCircle, DollarSign, Clock } from 'lucide-react';
import { api } from '@/lib/api';
import type { Invoice, Customer, Package, Payment } from '@/types';
import Card from '@/components/ui/Card';
import Button from '@/components/ui/Button';
import Badge from '@/components/ui/Badge';
import Modal from '@/components/ui/Modal';
import { Field, Input, Select, Textarea } from '@/components/ui/Field';
import { formatCurrency, formatDate, generateInvoiceNumber } from '@/lib/utils';

export default function Invoices() {
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [packages, setPackages] = useState<Package[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [paymentModal, setPaymentModal] = useState<Invoice | null>(null);
  const [editing, setEditing] = useState<Invoice | null>(null);

  const emptyForm = { invoice_number: '', customer_id: '', package_id: '', period_month: '', amount: '', due_date: '', notes: '' };
  const [form, setForm] = useState(emptyForm);
  const [paymentForm, setPaymentForm] = useState({ amount: '', method: 'cash', reference: '', notes: '' });

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    const [invData, custData, pkgData] = await Promise.all([
      api.getInvoices(),
      api.getCustomers(),
      api.getPackages(),
    ]);
    const allInvoices = invData as Invoice[];
    const allCustomers = custData as Customer[];
    const allPackages = pkgData as Package[];

    // Enrich invoices with customer and package relations
    const enriched = allInvoices.map((inv) => ({
      ...inv,
      customer: allCustomers.find((c) => c.id === inv.customer_id) ?? undefined,
      package: allPackages.find((p) => p.id === inv.package_id) ?? undefined,
    }));

    setInvoices(enriched.sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()));
    setCustomers(allCustomers.sort((a, b) => a.name.localeCompare(b.name)));
    setPackages(allPackages);
    setLoading(false);
  };

  const filtered = invoices.filter((inv) => {
    const matchSearch = !search ||
      inv.invoice_number.toLowerCase().includes(search.toLowerCase()) ||
      (inv.customer?.name ?? '').toLowerCase().includes(search.toLowerCase());
    const matchStatus = statusFilter === 'all' || inv.status === statusFilter;
    return matchSearch && matchStatus;
  });

  const openAdd = () => {
    setEditing(null);
    const now = new Date();
    const period = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    setForm({ ...emptyForm, invoice_number: generateInvoiceNumber(), period_month: period, due_date: now.toISOString().split('T')[0] });
    setModalOpen(true);
  };

  const handleCustomerChange = (customerId: string) => {
    const customer = customers.find((c) => c.id === customerId);
    const pkg = packages.find((p) => p.id === customer?.package_id);
    setForm({
      ...form,
      customer_id: customerId,
      package_id: customer?.package_id ?? '',
      amount: pkg ? String(pkg.price) : form.amount,
    });
  };

  const handleSave = async () => {
    const payload = {
      invoice_number: form.invoice_number,
      customer_id: form.customer_id,
      package_id: form.package_id || null,
      period_month: form.period_month,
      amount: parseFloat(form.amount) || 0,
      due_date: form.due_date,
      status: 'unpaid' as const,
      notes: form.notes || null,
    };
    if (editing) {
      await api.updateInvoice(editing.id, payload);
    } else {
      await api.createInvoice(payload);
    }
    setModalOpen(false);
    fetchData();
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Hapus tagihan ini?')) return;
    await api.deleteInvoice(id);
    fetchData();
  };

  const openPayment = (inv: Invoice) => {
    setPaymentModal(inv);
    setPaymentForm({ amount: String(inv.amount - Number(inv.paid_amount)), method: 'cash', reference: '', notes: '' });
  };

  const handlePayment = async () => {
    if (!paymentModal) return;
    const payAmount = parseFloat(paymentForm.amount) || 0;
    if (payAmount <= 0) return;

    await api.createPayment({
      invoice_id: paymentModal.id,
      customer_id: paymentModal.customer_id,
      amount: payAmount,
      method: paymentForm.method,
      reference: paymentForm.reference || null,
      notes: paymentForm.notes || null,
    });

    setPaymentModal(null);
    fetchData();
  };

  const statusBadge = (status: string) => {
    const map: Record<string, { color: 'green' | 'red' | 'yellow' | 'blue' | 'gray'; label: string }> = {
      paid: { color: 'green', label: 'Lunas' },
      unpaid: { color: 'red', label: 'Belum Bayar' },
      partial: { color: 'yellow', label: 'Sebagian' },
      overdue: { color: 'red', label: 'Jatuh Tempo' },
      cancelled: { color: 'gray', label: 'Batal' },
    };
    const cfg = map[status] ?? { color: 'gray' as const, label: status };
    return <Badge color={cfg.color}>{cfg.label}</Badge>;
  };

  // Generate bulk invoices
  const generateBulk = async () => {
    if (!confirm('Generate tagihan untuk semua pelanggan aktif bulan ini?')) return;
    const now = new Date();
    const period = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
    await api.bulkGenerateInvoices(period);
    fetchData();
  };

  if (loading) {
    return <div className="flex h-full items-center justify-center"><div className="animate-spin rounded-full h-10 w-10 border-4 border-blue-600 border-t-transparent" /></div>;
  }

  const totalUnpaid = invoices.filter((i) => i.status === 'unpaid' || i.status === 'overdue').reduce((s, i) => s + (Number(i.amount) - Number(i.paid_amount)), 0);
  const totalPaid = invoices.filter((i) => i.status === 'paid').reduce((s, i) => s + Number(i.paid_amount), 0);

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Tagihan</h1>
          <p className="text-sm text-slate-500">Kelola tagihan dan pembayaran pelanggan</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={generateBulk}>Generate Bulk</Button>
          <Button onClick={openAdd}><Plus className="h-4 w-4" /> Buat Tagihan</Button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <Card className="p-5">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-slate-500">Total Tagihan</p>
              <p className="mt-1 text-2xl font-bold text-slate-900">{invoices.length}</p>
            </div>
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-blue-50 text-blue-600"><FileText className="h-6 w-6" /></div>
          </div>
        </Card>
        <Card className="p-5">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-slate-500">Sudah Lunas</p>
              <p className="mt-1 text-2xl font-bold text-green-600">{formatCurrency(totalPaid)}</p>
            </div>
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-green-50 text-green-600"><CheckCircle className="h-6 w-6" /></div>
          </div>
        </Card>
        <Card className="p-5">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-sm text-slate-500">Belum Lunas</p>
              <p className="mt-1 text-2xl font-bold text-red-600">{formatCurrency(totalUnpaid)}</p>
            </div>
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-red-50 text-red-600"><Clock className="h-6 w-6" /></div>
          </div>
        </Card>
      </div>

      <Card className="p-4">
        <div className="flex flex-col gap-3 sm:flex-row">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Cari nomor tagihan atau nama..." className="pl-9" />
          </div>
          <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="sm:w-48">
            <option value="all">Semua Status</option>
            <option value="unpaid">Belum Bayar</option>
            <option value="paid">Lunas</option>
            <option value="partial">Sebagian</option>
            <option value="overdue">Jatuh Tempo</option>
            <option value="cancelled">Batal</option>
          </Select>
        </div>
      </Card>

      <Card>
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-left text-xs font-semibold uppercase text-slate-500">
                <th className="px-4 py-3">No. Tagihan</th>
                <th className="px-4 py-3">Pelanggan</th>
                <th className="px-4 py-3">Periode</th>
                <th className="px-4 py-3">Jumlah</th>
                <th className="px-4 py-3">Jatuh Tempo</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.length === 0 ? (
                <tr><td colSpan={7} className="px-4 py-12 text-center text-sm text-slate-500">Tidak ada tagihan</td></tr>
              ) : filtered.map((inv) => (
                <tr key={inv.id} className="hover:bg-slate-50">
                  <td className="px-4 py-3 text-sm font-medium text-slate-900">{inv.invoice_number}</td>
                  <td className="px-4 py-3 text-sm text-slate-600">{inv.customer?.name ?? '-'}</td>
                  <td className="px-4 py-3 text-sm text-slate-600">{inv.period_month}</td>
                  <td className="px-4 py-3 text-sm font-medium text-slate-900">{formatCurrency(Number(inv.amount))}</td>
                  <td className="px-4 py-3 text-sm text-slate-600">{formatDate(inv.due_date)}</td>
                  <td className="px-4 py-3">{statusBadge(inv.status)}</td>
                  <td className="px-4 py-3">
                    <div className="flex justify-end gap-1">
                      {inv.status !== 'paid' && inv.status !== 'cancelled' && (
                        <Button size="sm" variant="outline" onClick={() => openPayment(inv)}>Bayar</Button>
                      )}
                      <button onClick={() => handleDelete(inv.id)} className="rounded p-1.5 text-red-500 hover:bg-red-50">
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

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title={editing ? 'Edit Tagihan' : 'Buat Tagihan'}>
        <div className="space-y-4">
          <Field label="Nomor Tagihan" required>
            <Input value={form.invoice_number} onChange={(e) => setForm({ ...form, invoice_number: e.target.value })} />
          </Field>
          <Field label="Pelanggan" required>
            <Select value={form.customer_id} onChange={(e) => handleCustomerChange(e.target.value)}>
              <option value="">Pilih pelanggan</option>
              {customers.map((c) => (
                <option key={c.id} value={c.id}>{c.name} - {c.customer_code}</option>
              ))}
            </Select>
          </Field>
          <div className="grid grid-cols-2 gap-4">
            <Field label="Periode" required>
              <Input type="month" value={form.period_month} onChange={(e) => setForm({ ...form, period_month: e.target.value })} />
            </Field>
            <Field label="Jumlah" required>
              <Input type="number" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} />
            </Field>
          </div>
          <Field label="Jatuh Tempo" required>
            <Input type="date" value={form.due_date} onChange={(e) => setForm({ ...form, due_date: e.target.value })} />
          </Field>
          <Field label="Catatan">
            <Textarea value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} rows={2} />
          </Field>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={() => setModalOpen(false)}>Batal</Button>
            <Button onClick={handleSave}>{editing ? 'Simpan' : 'Buat'}</Button>
          </div>
        </div>
      </Modal>

      <Modal open={!!paymentModal} onClose={() => setPaymentModal(null)} title="Terima Pembayaran">
        {paymentModal && (
          <div className="space-y-4">
            <div className="rounded-lg bg-slate-50 p-4">
              <div className="flex justify-between text-sm">
                <span className="text-slate-500">Pelanggan</span>
                <span className="font-medium text-slate-900">{paymentModal.customer?.name}</span>
              </div>
              <div className="mt-2 flex justify-between text-sm">
                <span className="text-slate-500">Total Tagihan</span>
                <span className="font-medium text-slate-900">{formatCurrency(Number(paymentModal.amount))}</span>
              </div>
              <div className="mt-2 flex justify-between text-sm">
                <span className="text-slate-500">Sudah Dibayar</span>
                <span className="font-medium text-green-600">{formatCurrency(Number(paymentModal.paid_amount))}</span>
              </div>
              <div className="mt-2 flex justify-between border-t border-slate-200 pt-2 text-sm">
                <span className="text-slate-500">Sisa</span>
                <span className="font-bold text-red-600">{formatCurrency(Number(paymentModal.amount) - Number(paymentModal.paid_amount))}</span>
              </div>
            </div>
            <Field label="Jumlah Pembayaran" required>
              <Input type="number" value={paymentForm.amount} onChange={(e) => setPaymentForm({ ...paymentForm, amount: e.target.value })} />
            </Field>
            <Field label="Metode Pembayaran">
              <Select value={paymentForm.method} onChange={(e) => setPaymentForm({ ...paymentForm, method: e.target.value })}>
                <option value="cash">Tunai</option>
                <option value="transfer">Transfer</option>
                <option value="qris">QRIS</option>
                <option value="other">Lainnya</option>
              </Select>
            </Field>
            <Field label="Referensi">
              <Input value={paymentForm.reference} onChange={(e) => setPaymentForm({ ...paymentForm, reference: e.target.value })} placeholder="No. referensi (opsional)" />
            </Field>
            <div className="flex justify-end gap-2 pt-2">
              <Button variant="secondary" onClick={() => setPaymentModal(null)}>Batal</Button>
              <Button onClick={handlePayment}>Terima Pembayaran</Button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
