import { useEffect, useState } from 'react';
import { FileText, Users, Boxes, DollarSign, Download, TrendingUp, Wifi, WifiOff, Server, Activity } from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend } from 'recharts';
import { api } from '@/lib/api';
import type { Customer, Invoice, Odp, Payment, Package, MikrotikRouter, MikrotikInterface, MikrotikSystemResource } from '@/types';
import Card from '@/components/ui/Card';
import Button from '@/components/ui/Button';
import Badge from '@/components/ui/Badge';
import { Select } from '@/components/ui/Field';
import { formatCurrency, formatDate } from '@/lib/utils';

export default function Reports() {
  const [tab, setTab] = useState<'customer' | 'odp' | 'financial' | 'traffic'>('customer');
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [odps, setOdps] = useState<Odp[]>([]);
  const [routers, setRouters] = useState<MikrotikRouter[]>([]);
  const [loading, setLoading] = useState(true);
  const [period, setPeriod] = useState(new Date().toISOString().slice(0, 7));

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    const [custData, invData, payData, odpData, pkgData, routerData] = await Promise.all([
      api.getCustomers(),
      api.getInvoices(),
      api.getPayments(),
      api.getOdp(),
      api.getPackages(),
      api.getRouters(),
    ]);
    const allCustomers = custData as Customer[];
    const allPackages = pkgData as Package[];

    const enrichedCustomers = allCustomers.map((c) => ({
      ...c,
      package: allPackages.find((p) => p.id === c.package_id) ?? undefined,
    }));

    const allInvoices = (invData as Invoice[]).map((inv) => ({
      ...inv,
      customer: allCustomers.find((c) => c.id === inv.customer_id) ?? undefined,
    }));

    const allPayments = (payData as Payment[]).map((p) => ({
      ...p,
      customer: allCustomers.find((c) => c.id === p.customer_id) ?? undefined,
      invoice: allInvoices.find((i) => i.id === p.invoice_id) ?? undefined,
    }));

    setCustomers(enrichedCustomers);
    setInvoices(allInvoices);
    setPayments(allPayments);
    setOdps(odpData as Odp[]);
    setRouters((routerData as MikrotikRouter[]).filter((r) => r.is_active));
    setLoading(false);
  };

  const exportToExcel = (data: Record<string, unknown>[], filename: string, sheetName: string) => {
    if (data.length === 0) return;
    const headers = Object.keys(data[0]);

    let xml = '<?xml version="1.0" encoding="UTF-8"?>\n';
    xml += '<?mso-application progid="Excel.Sheet"?>\n';
    xml += '<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet" xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">\n';
    xml += `<Worksheet ss:Name="${sheetName}">\n`;
    xml += '<Table>\n';

    // Header row
    xml += '<Row>\n';
    for (const h of headers) {
      xml += `<Cell><Data ss:Type="String">${escapeXml(h)}</Data></Cell>\n`;
    }
    xml += '</Row>\n';

    // Data rows
    for (const row of data) {
      xml += '<Row>\n';
      for (const h of headers) {
        const val = row[h];
        const str = val === null || val === undefined ? '' : String(val);
        const isNumeric = !isNaN(Number(str)) && str !== '' && !str.includes('T');
        xml += `<Cell><Data ss:Type="${isNumeric ? 'Number' : 'String'}">${escapeXml(str)}</Data></Cell>\n`;
      }
      xml += '</Row>\n';
    }

    xml += '</Table>\n';
    xml += '</Worksheet>\n';
    xml += '</Workbook>\n';

    const blob = new Blob([xml], { type: 'application/vnd.ms-excel' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const escapeXml = (s: string): string => {
    return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
  };

  if (loading) {
    return <div className="flex h-full items-center justify-center"><div className="animate-spin rounded-full h-10 w-10 border-4 border-blue-600 border-t-transparent" /></div>;
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Laporan</h1>
        <p className="text-sm text-slate-500">Laporan pelanggan, ODP, keuangan, dan traffic - export ke Excel</p>
      </div>

      <div className="flex flex-wrap gap-2">
        <button onClick={() => setTab('customer')} className={`flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium ${tab === 'customer' ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-600'}`}>
          <Users className="h-4 w-4" /> Laporan Pelanggan
        </button>
        <button onClick={() => setTab('odp')} className={`flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium ${tab === 'odp' ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-600'}`}>
          <Boxes className="h-4 w-4" /> Laporan ODP
        </button>
        <button onClick={() => setTab('financial')} className={`flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium ${tab === 'financial' ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-600'}`}>
          <DollarSign className="h-4 w-4" /> Laporan Keuangan
        </button>
        <button onClick={() => setTab('traffic')} className={`flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-medium ${tab === 'traffic' ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-600'}`}>
          <Activity className="h-4 w-4" /> Laporan Traffic
        </button>
      </div>

      {tab === 'customer' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
            <Card className="p-4"><p className="text-sm text-slate-500">Total Pelanggan</p><p className="mt-1 text-2xl font-bold text-slate-900">{customers.length}</p></Card>
            <Card className="p-4"><p className="text-sm text-slate-500">Online</p><p className="mt-1 text-2xl font-bold text-green-600">{customers.filter((c) => c.status === 'online').length}</p></Card>
            <Card className="p-4"><p className="text-sm text-slate-500">Offline</p><p className="mt-1 text-2xl font-bold text-red-600">{customers.filter((c) => c.status === 'offline').length}</p></Card>
            <Card className="p-4"><p className="text-sm text-slate-500">Isolir/Suspend</p><p className="mt-1 text-2xl font-bold text-yellow-600">{customers.filter((c) => c.status === 'isolir' || c.status === 'suspended').length}</p></Card>
          </div>
          <Card>
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <h3 className="text-base font-semibold text-slate-900">Daftar Pelanggan</h3>
              <Button size="sm" variant="outline" onClick={() => exportToExcel(customers.map((c) => ({ Kode: c.customer_code, Nama: c.name, Telepon: c.phone ?? '', Email: c.email ?? '', Alamat: c.address ?? '', Paket: c.package?.name ?? '', 'PPPoE User': c.pppoe_username ?? '', Status: c.status, 'Tgl Pasang': c.install_date ?? '', 'Hari Tagihan': c.billing_day })), 'laporan-pelanggan.xls', 'Pelanggan')}>
                <Download className="h-4 w-4" /> Export Excel
              </Button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-left text-xs font-semibold uppercase text-slate-500">
                    <th className="px-4 py-3">Kode</th>
                    <th className="px-4 py-3">Nama</th>
                    <th className="px-4 py-3">Telepon</th>
                    <th className="px-4 py-3">Paket</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Pasang</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {customers.map((c) => (
                    <tr key={c.id} className="hover:bg-slate-50">
                      <td className="px-4 py-3 text-sm font-medium text-slate-900">{c.customer_code}</td>
                      <td className="px-4 py-3 text-sm text-slate-900">{c.name}</td>
                      <td className="px-4 py-3 text-sm text-slate-600">{c.phone ?? '-'}</td>
                      <td className="px-4 py-3 text-sm text-slate-600">{c.package?.name ?? '-'}</td>
                      <td className="px-4 py-3"><Badge color={c.status === 'online' ? 'green' : c.status === 'offline' ? 'red' : c.status === 'active' ? 'blue' : 'yellow'}>{c.status}</Badge></td>
                      <td className="px-4 py-3 text-sm text-slate-600">{c.install_date ? formatDate(c.install_date) : '-'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      )}

      {tab === 'odp' && (
        <div className="space-y-4">
          <div className="grid grid-cols-3 gap-4">
            <Card className="p-4"><p className="text-sm text-slate-500">Total ODP</p><p className="mt-1 text-2xl font-bold text-slate-900">{odps.length}</p></Card>
            <Card className="p-4"><p className="text-sm text-slate-500">Total Port</p><p className="mt-1 text-2xl font-bold text-slate-900">{odps.reduce((s, o) => s + o.port_count, 0)}</p></Card>
            <Card className="p-4"><p className="text-sm text-slate-500">Port Terpakai</p><p className="mt-1 text-2xl font-bold text-green-600">{odps.reduce((s, o) => s + o.used_ports, 0)}</p></Card>
          </div>
          <Card>
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
              <h3 className="text-base font-semibold text-slate-900">Status ODP</h3>
              <Button size="sm" variant="outline" onClick={() => exportToExcel(odps.map((o) => ({ Kode: o.odp_code, Nama: o.name, Rasio: o.splitter_ratio, 'Total Port': o.port_count, Terpakai: o.used_ports, Tersisa: o.port_count - o.used_ports, Utilisasi: `${o.port_count > 0 ? ((o.used_ports / o.port_count) * 100).toFixed(0) : 0}%`, Lokasi: o.location ?? '' })), 'laporan-odp.xls', 'ODP')}>
                <Download className="h-4 w-4" /> Export Excel
              </Button>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-left text-xs font-semibold uppercase text-slate-500">
                    <th className="px-4 py-3">Kode</th>
                    <th className="px-4 py-3">Nama</th>
                    <th className="px-4 py-3">Rasio</th>
                    <th className="px-4 py-3">Total Port</th>
                    <th className="px-4 py-3">Terpakai</th>
                    <th className="px-4 py-3">Tersisa</th>
                    <th className="px-4 py-3">Utilisasi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {odps.map((o) => {
                    const util = o.port_count > 0 ? (o.used_ports / o.port_count) * 100 : 0;
                    return (
                      <tr key={o.id} className="hover:bg-slate-50">
                        <td className="px-4 py-3 text-sm font-medium text-slate-900">{o.odp_code}</td>
                        <td className="px-4 py-3 text-sm text-slate-900">{o.name}</td>
                        <td className="px-4 py-3"><Badge color="blue">{o.splitter_ratio}</Badge></td>
                        <td className="px-4 py-3 text-sm text-slate-600">{o.port_count}</td>
                        <td className="px-4 py-3 text-sm text-green-600">{o.used_ports}</td>
                        <td className="px-4 py-3 text-sm text-blue-600">{o.port_count - o.used_ports}</td>
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2">
                            <div className="h-2 w-20 overflow-hidden rounded-full bg-slate-100">
                              <div className={`h-full rounded-full ${util > 80 ? 'bg-red-500' : util > 50 ? 'bg-yellow-500' : 'bg-green-500'}`} style={{ width: `${util}%` }} />
                            </div>
                            <span className="text-xs text-slate-500">{util.toFixed(0)}%</span>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      )}

      {tab === 'financial' && (
        <div className="space-y-4">
          <div className="flex items-center gap-3">
            <Select value={period} onChange={(e) => setPeriod(e.target.value)} className="max-w-xs">
              {Array.from({ length: 12 }, (_, i) => {
                const d = new Date();
                d.setMonth(d.getMonth() - i);
                const val = d.toISOString().slice(0, 7);
                const label = d.toLocaleDateString('id-ID', { month: 'long', year: 'numeric' });
                return <option key={val} value={val}>{label}</option>;
              })}
            </Select>
          </div>

          {(() => {
            const periodInvoices = invoices.filter((i) => i.period_month === period);
            const periodPayments = payments.filter((p) => p.paid_at?.startsWith(period));
            const totalBilled = periodInvoices.reduce((s, i) => s + Number(i.amount), 0);
            const totalPaid = periodPayments.reduce((s, p) => s + Number(p.amount), 0);
            const totalUnpaid = periodInvoices.filter((i) => i.status !== 'paid' && i.status !== 'cancelled').reduce((s, i) => s + (Number(i.amount) - Number(i.paid_amount)), 0);

            return (
              <>
                <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                  <Card className="p-5"><div className="flex items-center justify-between"><div><p className="text-sm text-slate-500">Total Tagihan</p><p className="mt-1 text-2xl font-bold text-slate-900">{formatCurrency(totalBilled)}</p></div><div className="flex h-12 w-12 items-center justify-center rounded-xl bg-blue-50 text-blue-600"><FileText className="h-6 w-6" /></div></div></Card>
                  <Card className="p-5"><div className="flex items-center justify-between"><div><p className="text-sm text-slate-500">Total Diterima</p><p className="mt-1 text-2xl font-bold text-green-600">{formatCurrency(totalPaid)}</p></div><div className="flex h-12 w-12 items-center justify-center rounded-xl bg-green-50 text-green-600"><TrendingUp className="h-6 w-6" /></div></div></Card>
                  <Card className="p-5"><div className="flex items-center justify-between"><div><p className="text-sm text-slate-500">Belum Lunas</p><p className="mt-1 text-2xl font-bold text-red-600">{formatCurrency(totalUnpaid)}</p></div><div className="flex h-12 w-12 items-center justify-center rounded-xl bg-red-50 text-red-600"><DollarSign className="h-6 w-6" /></div></div></Card>
                </div>

                <Card>
                  <div className="border-b border-slate-200 px-5 py-4">
                    <h3 className="text-base font-semibold text-slate-900">Pembayaran Per Metode</h3>
                  </div>
                  <div className="p-5">
                    <ResponsiveContainer width="100%" height={300}>
                      <BarChart data={Object.entries(
                        periodPayments.reduce((acc, p) => {
                          acc[p.method] = (acc[p.method] ?? 0) + Number(p.amount);
                          return acc;
                        }, {} as Record<string, number>)
                      ).map(([method, amount]) => ({ method: method.toUpperCase(), amount }))}>
                        <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                        <XAxis dataKey="method" stroke="#64748b" fontSize={12} />
                        <YAxis stroke="#64748b" fontSize={12} tickFormatter={(v) => `${(v / 1000).toFixed(0)}k`} />
                        <Tooltip formatter={(v) => formatCurrency(Number(v))} />
                        <Bar dataKey="amount" fill="#3b82f6" radius={[4, 4, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </Card>

                <Card>
                  <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
                    <h3 className="text-base font-semibold text-slate-900">Riwayat Pembayaran</h3>
                    <Button size="sm" variant="outline" onClick={() => exportToExcel(periodPayments.map((p) => ({ Tanggal: p.paid_at ?? '', Pelanggan: p.customer?.name ?? '', Jumlah: p.amount, Metode: p.method, Referensi: p.reference ?? '', Catatan: p.notes ?? '' })), `laporan-keuangan-${period}.xls`, 'Pembayaran')}>
                      <Download className="h-4 w-4" /> Export Excel
                    </Button>
                  </div>
                  <div className="overflow-x-auto">
                    <table className="w-full">
                      <thead>
                        <tr className="border-b border-slate-200 bg-slate-50 text-left text-xs font-semibold uppercase text-slate-500">
                          <th className="px-4 py-3">Tanggal</th>
                          <th className="px-4 py-3">Pelanggan</th>
                          <th className="px-4 py-3">Jumlah</th>
                          <th className="px-4 py-3">Metode</th>
                          <th className="px-4 py-3">Referensi</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {periodPayments.length === 0 ? (
                          <tr><td colSpan={5} className="px-4 py-12 text-center text-sm text-slate-500">Tidak ada pembayaran pada periode ini</td></tr>
                        ) : periodPayments.map((p) => (
                          <tr key={p.id} className="hover:bg-slate-50">
                            <td className="px-4 py-3 text-sm text-slate-600">{formatDate(p.paid_at)}</td>
                            <td className="px-4 py-3 text-sm font-medium text-slate-900">{p.customer?.name ?? '-'}</td>
                            <td className="px-4 py-3 text-sm font-medium text-green-600">{formatCurrency(Number(p.amount))}</td>
                            <td className="px-4 py-3"><Badge color="blue">{p.method}</Badge></td>
                            <td className="px-4 py-3 text-sm text-slate-600">{p.reference ?? '-'}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </Card>
              </>
            );
          })()}
        </div>
      )}

      {tab === 'traffic' && <TrafficReport routers={routers} exportToExcel={exportToExcel} />}
    </div>
  );
}

function TrafficReport({ routers, exportToExcel }: { routers: MikrotikRouter[]; exportToExcel: (data: Record<string, unknown>[], filename: string, sheetName: string) => void }) {
  const [selectedRouter, setSelectedRouter] = useState<string>(routers[0]?.id ?? '');
  const [system, setSystem] = useState<MikrotikSystemResource | null>(null);
  const [interfaces, setInterfaces] = useState<MikrotikInterface[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!selectedRouter) return;
    setLoading(true);
    setError(null);
    Promise.all([
      api.getSystemResources(selectedRouter),
      api.getInterfaces(selectedRouter),
    ]).then(([sysRes, ifRes]) => {
      if (sysRes.success && sysRes.data) setSystem(sysRes.data);
      else setError(sysRes.error || 'Gagal mengambil data');
      if (ifRes.success && ifRes.data) setInterfaces(ifRes.data);
      setLoading(false);
    });
  }, [selectedRouter]);

  const formatBytes = (bytes: number): string => {
    if (bytes === 0) return '0 B';
    const units = ['B', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.floor(Math.log(bytes) / Math.log(1024));
    return `${(bytes / Math.pow(1024, i)).toFixed(2)} ${units[i]}`;
  };

  if (routers.length === 0) {
    return (
      <Card className="p-12 text-center">
        <Server className="mx-auto h-12 w-12 text-slate-300" />
        <p className="mt-4 text-slate-500">Belum ada router aktif untuk ditampilkan.</p>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-3">
        <Select value={selectedRouter} onChange={(e) => setSelectedRouter(e.target.value)} className="max-w-xs">
          {routers.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
        </Select>
        {system && (
          <Button size="sm" variant="outline" onClick={() => exportToExcel([
            { Router: system.identity, 'CPU Load (%)': system.cpu_load, 'Memory Free (B)': system.free_memory, 'Memory Total (B)': system.total_memory, 'Storage Free (B)': system.free_hdd, 'Storage Total (B)': system.total_hdd, 'Suhu CPU (C)': system.cpu_temperature, 'Board Suhu (C)': system.temperature, Uptime: system.uptime, Version: system.version, Board: system.board, Architecture: system.architecture, Time: system.time, Date: system.date },
            ...interfaces.map((i) => ({ Router: system.identity, 'CPU Load (%)': '', 'Memory Free (B)': '', 'Memory Total (B)': '', 'Storage Free (B)': '', 'Storage Total (B)': '', 'Suhu CPU (C)': '', 'Board Suhu (C)': '', Uptime: '', Version: '', Board: '', Architecture: '', Time: '', Date: '', Interface: i.name, Type: i.type, 'RX Bytes': i.rx_byte, 'TX Bytes': i.tx_byte, 'RX Packets': i.rx_packet, 'TX Packets': i.tx_packet, Running: i.running ? 'Yes' : 'No', MTU: i.actual_mtu })),
          ], `laporan-traffic-${system.identity}.xls`, 'Traffic')}>
            <Download className="h-4 w-4" /> Export Excel
          </Button>
        )}
      </div>

      {loading && <div className="flex h-40 items-center justify-center"><div className="animate-spin rounded-full h-8 w-8 border-4 border-blue-600 border-t-transparent" /></div>}

      {error && (
        <Card className="border-red-200 bg-red-50 p-4">
          <p className="text-sm text-red-700">{error}</p>
        </Card>
      )}

      {system && !loading && (
        <>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
            <Card className="p-4">
              <p className="text-sm text-slate-500">Router</p>
              <p className="mt-1 text-lg font-bold text-slate-900">{system.identity}</p>
              <p className="text-xs text-slate-500">{system.version}</p>
            </Card>
            <Card className="p-4">
              <p className="text-sm text-slate-500">CPU Load</p>
              <p className="mt-1 text-lg font-bold text-slate-900">{system.cpu_load}%</p>
            </Card>
            <Card className="p-4">
              <p className="text-sm text-slate-500">Memory</p>
              <p className="mt-1 text-lg font-bold text-slate-900">{formatBytes(system.free_memory)} / {formatBytes(system.total_memory)}</p>
            </Card>
            <Card className="p-4">
              <p className="text-sm text-slate-500">Uptime</p>
              <p className="mt-1 text-lg font-bold text-slate-900">{system.uptime}</p>
            </Card>
          </div>

          <Card>
            <div className="border-b border-slate-200 px-5 py-4">
              <h3 className="text-base font-semibold text-slate-900">Interface Traffic</h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50 text-left text-xs font-semibold uppercase text-slate-500">
                    <th className="px-4 py-3">Interface</th>
                    <th className="px-4 py-3">Tipe</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">RX</th>
                    <th className="px-4 py-3 text-right">TX</th>
                    <th className="px-4 py-3 text-right">RX Packets</th>
                    <th className="px-4 py-3 text-right">TX Packets</th>
                    <th className="px-4 py-3 text-right">RX Error</th>
                    <th className="px-4 py-3 text-right">TX Error</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {interfaces.map((i) => (
                    <tr key={i.name} className="hover:bg-slate-50">
                      <td className="px-4 py-3 text-sm font-medium text-slate-900">{i.name}</td>
                      <td className="px-4 py-3 text-sm text-slate-600">{i.type}</td>
                      <td className="px-4 py-3">
                        {i.disabled ? <Badge color="red">Disabled</Badge> : i.running ? <Badge color="green">Running</Badge> : <Badge color="gray">Stopped</Badge>}
                      </td>
                      <td className="px-4 py-3 text-right text-sm text-green-600">{formatBytes(i.rx_byte)}</td>
                      <td className="px-4 py-3 text-right text-sm text-blue-600">{formatBytes(i.tx_byte)}</td>
                      <td className="px-4 py-3 text-right text-sm text-slate-600">{i.rx_packet.toLocaleString()}</td>
                      <td className="px-4 py-3 text-right text-sm text-slate-600">{i.tx_packet.toLocaleString()}</td>
                      <td className="px-4 py-3 text-right text-sm text-red-600">{i.rx_error}</td>
                      <td className="px-4 py-3 text-right text-sm text-red-600">{i.tx_error}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </>
      )}
    </div>
  );
}
