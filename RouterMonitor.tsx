import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Users, Wifi, WifiOff, DollarSign, TrendingUp, TrendingDown, AlertTriangle, Router as RouterIcon,
  Network, Boxes, Activity,
} from 'lucide-react';
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell, Legend, BarChart, Bar,
} from 'recharts';
import { api } from '@/lib/api';
import { formatCurrency, timeAgo } from '@/lib/utils';
import Card from '@/components/ui/Card';
import Badge from '@/components/ui/Badge';
import type { Alert, Customer, Invoice, Olt, Odp, MikrotikRouter } from '@/types';

interface Stats {
  totalCustomers: number;
  onlineCustomers: number;
  offlineCustomers: number;
  totalRouters: number;
  totalOlts: number;
  totalOdp: number;
  monthlyRevenue: number;
  unpaidInvoices: number;
  activeAlerts: number;
}

const PIE_COLORS = ['#10b981', '#ef4444', '#f59e0b', '#3b82f6'];

export default function Dashboard() {
  const [stats, setStats] = useState<Stats>({
    totalCustomers: 0, onlineCustomers: 0, offlineCustomers: 0, totalRouters: 0,
    totalOlts: 0, totalOdp: 0, monthlyRevenue: 0, unpaidInvoices: 0, activeAlerts: 0,
  });
  const [recentAlerts, setRecentAlerts] = useState<Alert[]>([]);
  const [revenueData, setRevenueData] = useState<{ name: string; revenue: number }[]>([]);
  const [statusData, setStatusData] = useState<{ name: string; value: number }[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchDashboard();
    const interval = setInterval(fetchDashboard, 30000);
    return () => clearInterval(interval);
  }, []);

  const fetchDashboard = async () => {
    const [customers, routers, olts, odp, invoices, alerts] = await Promise.all([
      api.getCustomers(),
      api.getRouters(),
      api.getOlts(),
      api.getOdp(),
      api.getInvoices(),
      api.getAlerts(),
    ]);

    const customerList = customers as Customer[];
    const online = customerList.filter((c) => c.status === 'online').length;
    const offline = customerList.filter((c) => c.status === 'offline').length;
    const suspended = customerList.filter((c) => c.status === 'suspended' || c.status === 'isolir').length;
    const active = customerList.filter((c) => c.status === 'active').length;

    const invoiceList = invoices as Invoice[];
    const now = new Date();
    const monthRevenue = invoiceList
      .filter((i) => i.status === 'paid')
      .reduce((sum, i) => sum + Number(i.paid_amount), 0);
    const unpaid = invoiceList.filter((i) => i.status === 'unpaid' || i.status === 'overdue').length;

    const alertList = (alerts as Alert[]).sort(
      (a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
    ).slice(0, 5);

    setStats({
      totalCustomers: customerList.length,
      onlineCustomers: online,
      offlineCustomers: offline,
      totalRouters: (routers as MikrotikRouter[]).length,
      totalOlts: (olts as Olt[]).length,
      totalOdp: (odp as Odp[]).length,
      monthlyRevenue: monthRevenue,
      unpaidInvoices: unpaid,
      activeAlerts: (alerts as Alert[]).filter((a) => !a.is_read).length,
    });

    setRecentAlerts(alertList);
    setStatusData([
      { name: 'Online', value: online },
      { name: 'Offline', value: offline },
      { name: 'Suspended', value: suspended },
      { name: 'Active', value: active },
    ]);

    // Build revenue chart from last 6 months
    const months: { name: string; revenue: number }[] = [];
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const monthStr = d.toLocaleDateString('id-ID', { month: 'short' });
      const rev = invoiceList
        .filter((inv) => {
          const invDate = new Date(inv.due_date);
          return invDate.getMonth() === d.getMonth() && invDate.getFullYear() === d.getFullYear() && inv.status === 'paid';
        })
        .reduce((sum, inv) => sum + Number(inv.paid_amount), 0);
      months.push({ name: monthStr, revenue: rev });
    }
    setRevenueData(months);
    setLoading(false);
  };

  const statCards = [
    { label: 'Total Pelanggan', value: stats.totalCustomers, icon: Users, color: 'blue', link: '/customers' },
    { label: 'Pelanggan Online', value: stats.onlineCustomers, icon: Wifi, color: 'green', link: '/customers' },
    { label: 'Pelanggan Offline', value: stats.offlineCustomers, icon: WifiOff, color: 'red', link: '/customers' },
    { label: 'Pendapatan Bulan Ini', value: formatCurrency(stats.monthlyRevenue), icon: DollarSign, color: 'emerald', link: '/invoices' },
    { label: 'Tagihan Belum Lunas', value: stats.unpaidInvoices, icon: TrendingDown, color: 'orange', link: '/invoices' },
    { label: 'Router MikroTik', value: stats.totalRouters, icon: RouterIcon, color: 'indigo', link: '/routers' },
    { label: 'Perangkat OLT', value: stats.totalOlts, icon: Network, color: 'purple', link: '/olts' },
    { label: 'Total ODP', value: stats.totalOdp, icon: Boxes, color: 'teal', link: '/odp' },
  ];

  const colorMap: Record<string, string> = {
    blue: 'bg-blue-50 text-blue-600',
    green: 'bg-green-50 text-green-600',
    red: 'bg-red-50 text-red-600',
    emerald: 'bg-emerald-50 text-emerald-600',
    orange: 'bg-orange-50 text-orange-600',
    indigo: 'bg-indigo-50 text-indigo-600',
    purple: 'bg-purple-50 text-purple-600',
    teal: 'bg-teal-50 text-teal-600',
  };

  if (loading) {
    return (
      <div className="flex h-full items-center justify-center">
        <div className="animate-spin rounded-full h-10 w-10 border-4 border-blue-600 border-t-transparent" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Dashboard</h1>
        <p className="text-sm text-slate-500">Ringkasan operasional jaringan ISP Anda</p>
      </div>

      {/* Stat cards */}
      <div className="grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-4">
        {statCards.map((card) => (
          <Link key={card.label} to={card.link}>
            <Card className="p-5 transition-shadow hover:shadow-md">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-medium text-slate-500">{card.label}</p>
                  <p className="mt-1 text-2xl font-bold text-slate-900">{card.value}</p>
                </div>
                <div className={`flex h-12 w-12 items-center justify-center rounded-xl ${colorMap[card.color]}`}>
                  <card.icon className="h-6 w-6" />
                </div>
              </div>
            </Card>
          </Link>
        ))}
      </div>

      {/* Charts */}
      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <div className="border-b border-slate-200 px-5 py-4">
            <h3 className="text-base font-semibold text-slate-900">Tren Pendapatan</h3>
            <p className="text-sm text-slate-500">6 bulan terakhir</p>
          </div>
          <div className="p-5">
            <ResponsiveContainer width="100%" height={280}>
              <AreaChart data={revenueData}>
                <defs>
                  <linearGradient id="revGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="#3b82f6" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="name" stroke="#64748b" fontSize={12} />
                <YAxis stroke="#64748b" fontSize={12} tickFormatter={(v) => `${(v / 1000).toFixed(0)}k`} />
                <Tooltip formatter={(v) => formatCurrency(Number(v))} />
                <Area type="monotone" dataKey="revenue" stroke="#3b82f6" strokeWidth={2} fill="url(#revGrad)" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card>
          <div className="border-b border-slate-200 px-5 py-4">
            <h3 className="text-base font-semibold text-slate-900">Status Pelanggan</h3>
          </div>
          <div className="p-5">
            <ResponsiveContainer width="100%" height={280}>
              <PieChart>
                <Pie data={statusData} cx="50%" cy="50%" innerRadius={50} outerRadius={90} paddingAngle={3} dataKey="value">
                  {statusData.map((_, i) => (
                    <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>

      {/* Recent alerts */}
      <Card>
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-5 w-5 text-orange-500" />
            <h3 className="text-base font-semibold text-slate-900">Alert Terbaru</h3>
          </div>
          <Link to="/alerts" className="text-sm text-blue-600 hover:underline">Lihat semua</Link>
        </div>
        <div className="divide-y divide-slate-100">
          {recentAlerts.length === 0 ? (
            <p className="px-5 py-8 text-center text-sm text-slate-500">Tidak ada alert terbaru</p>
          ) : (
            recentAlerts.map((alert) => (
              <div key={alert.id} className="flex items-center gap-3 px-5 py-3">
                <span
                  className={`flex h-8 w-8 items-center justify-center rounded-lg ${
                    alert.severity === 'critical' ? 'bg-red-100 text-red-600' : alert.severity === 'warning' ? 'bg-yellow-100 text-yellow-600' : 'bg-blue-100 text-blue-600'
                  }`}
                >
                  <Activity className="h-4 w-4" />
                </span>
                <div className="flex-1">
                  <p className="text-sm font-medium text-slate-900">{alert.title}</p>
                  <p className="text-xs text-slate-500">{alert.message}</p>
                </div>
                <Badge color={alert.severity === 'critical' ? 'red' : alert.severity === 'warning' ? 'yellow' : 'blue'}>
                  {alert.severity}
                </Badge>
                <span className="text-xs text-slate-400">{timeAgo(alert.created_at)}</span>
              </div>
            ))
          )}
        </div>
      </Card>
    </div>
  );
}
