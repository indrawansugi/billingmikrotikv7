import { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle, Bell, BellOff, Filter } from 'lucide-react';
import { api } from '@/lib/api';
import type { Alert } from '@/types';
import Card from '@/components/ui/Card';
import Button from '@/components/ui/Button';
import Badge from '@/components/ui/Badge';
import { Select } from '@/components/ui/Field';
import { timeAgo, formatDateTime } from '@/lib/utils';

export default function Alerts() {
  const [alerts, setAlerts] = useState<Alert[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('all');

  useEffect(() => {
    fetchAlerts();
    const interval = setInterval(fetchAlerts, 15000);
    return () => clearInterval(interval);
  }, []);

  const fetchAlerts = async () => {
    const data = await api.getAlerts();
    setAlerts((data as Alert[]).sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()).slice(0, 100));
    setLoading(false);
  };

  const filtered = filter === 'all' ? alerts : filter === 'unread' ? alerts.filter((a) => !a.is_read) : filter === 'critical' ? alerts.filter((a) => a.severity === 'critical') : alerts.filter((a) => a.type === filter);

  const markRead = async (id: string) => {
    await api.markAlertRead(id);
    fetchAlerts();
  };

  const resolveAlert = async (id: string) => {
    await api.resolveAlert(id);
    fetchAlerts();
  };

  const markAllRead = async () => {
    await api.markAllAlertsRead();
    fetchAlerts();
  };

  const typeLabels: Record<string, string> = {
    customer_offline: 'Pelanggan Offline',
    customer_online: 'Pelanggan Online',
    high_attenuation: 'Redaman Tinggi',
    low_rx_power: 'RX Power Rendah',
    router_down: 'Router Down',
    invoice_overdue: 'Tagihan Jatuh Tempo',
    ont_los: 'ONT LOS',
    port_dead: 'Port Mati',
  };

  const severityIcon = (severity: string) => {
    if (severity === 'critical') return <AlertTriangle className="h-5 w-5 text-red-500" />;
    if (severity === 'warning') return <AlertTriangle className="h-5 w-5 text-yellow-500" />;
    return <Bell className="h-5 w-5 text-blue-500" />;
  };

  if (loading) {
    return <div className="flex h-full items-center justify-center"><div className="animate-spin rounded-full h-10 w-10 border-4 border-blue-600 border-t-transparent" /></div>;
  }

  const unreadCount = alerts.filter((a) => !a.is_read).length;
  const criticalCount = alerts.filter((a) => a.severity === 'critical' && !a.is_resolved).length;

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Alert</h1>
          <p className="text-sm text-slate-500">{unreadCount} belum dibaca, {criticalCount} kritis</p>
        </div>
        <Button variant="outline" onClick={markAllRead}><CheckCircle className="h-4 w-4" /> Tandai Semua Dibaca</Button>
      </div>

      <Card className="p-4">
        <div className="flex items-center gap-3">
          <Filter className="h-4 w-4 text-slate-400" />
          <Select value={filter} onChange={(e) => setFilter(e.target.value)} className="max-w-xs">
            <option value="all">Semua Alert</option>
            <option value="unread">Belum Dibaca</option>
            <option value="critical">Kritis</option>
            {Object.entries(typeLabels).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </Select>
        </div>
      </Card>

      <Card>
        <div className="divide-y divide-slate-100">
          {filtered.length === 0 ? (
            <div className="px-5 py-12 text-center">
              <BellOff className="mx-auto h-12 w-12 text-slate-300" />
              <p className="mt-4 text-slate-500">Tidak ada alert</p>
            </div>
          ) : filtered.map((alert) => (
            <div key={alert.id} className={`flex items-start gap-3 px-5 py-4 ${!alert.is_read ? 'bg-blue-50/50' : ''} ${alert.is_resolved ? 'opacity-60' : ''}`}>
              <div className="mt-0.5">{severityIcon(alert.severity)}</div>
              <div className="flex-1">
                <div className="flex items-center gap-2">
                  <p className="text-sm font-semibold text-slate-900">{alert.title}</p>
                  {!alert.is_read && <span className="h-2 w-2 rounded-full bg-blue-500" />}
                  {alert.is_resolved && <Badge color="green">Selesai</Badge>}
                </div>
                <p className="mt-0.5 text-sm text-slate-600">{alert.message}</p>
                <div className="mt-1.5 flex items-center gap-3">
                  <Badge color={alert.severity === 'critical' ? 'red' : alert.severity === 'warning' ? 'yellow' : 'blue'}>
                    {typeLabels[alert.type] ?? alert.type}
                  </Badge>
                  <span className="text-xs text-slate-400">{timeAgo(alert.created_at)}</span>
                  {alert.resolved_at && <span className="text-xs text-slate-400">Selesai: {formatDateTime(alert.resolved_at)}</span>}
                </div>
              </div>
              <div className="flex gap-1">
                {!alert.is_read && (
                  <button onClick={() => markRead(alert.id)} className="rounded p-1.5 text-slate-500 hover:bg-slate-100" title="Tandai dibaca">
                    <Bell className="h-4 w-4" />
                  </button>
                )}
                {!alert.is_resolved && (
                  <button onClick={() => resolveAlert(alert.id)} className="rounded p-1.5 text-green-500 hover:bg-green-50" title="Selesaikan">
                    <CheckCircle className="h-4 w-4" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
