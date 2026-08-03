import { useEffect, useState, useRef, useCallback } from 'react';
import { Cpu, MemoryStick, HardDrive, Thermometer, Zap, Clock, Activity, ArrowDown, ArrowUp, Wifi, AlertCircle, RefreshCw, Server, Gauge } from 'lucide-react';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend, AreaChart, Area } from 'recharts';
import { api } from '@/lib/api';
import type { MikrotikRouter, MikrotikSystemResource, MikrotikInterface, MikrotikPppoeConnection } from '@/types';
import Card from '@/components/ui/Card';
import Button from '@/components/ui/Button';
import Badge from '@/components/ui/Badge';
import { Select } from '@/components/ui/Field';
import { formatNumber, formatDateTime } from '@/lib/utils';

interface TrafficSample {
  time: string;
  rx: number;
  tx: number;
  rx_rate: number;
  tx_rate: number;
}

function formatBytes(bytes: number): string {
  if (bytes === 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.floor(Math.log(bytes) / Math.log(1024));
  return `${(bytes / Math.pow(1024, i)).toFixed(2)} ${units[i]}`;
}

function formatBitRate(bytesPerSec: number): string {
  if (bytesPerSec === 0) return '0 bps';
  const bits = bytesPerSec * 8;
  const units = ['bps', 'Kbps', 'Mbps', 'Gbps'];
  const i = Math.floor(Math.log(bits) / Math.log(1000));
  return `${(bits / Math.pow(1000, i)).toFixed(2)} ${units[i]}`;
}

function parseUptime(uptime: string): string {
  if (!uptime) return '-';
  return uptime;
}

export default function RouterMonitor() {
  const [routers, setRouters] = useState<MikrotikRouter[]>([]);
  const [selectedRouter, setSelectedRouter] = useState<string>('');
  const [system, setSystem] = useState<MikrotikSystemResource | null>(null);
  const [interfaces, setInterfaces] = useState<MikrotikInterface[]>([]);
  const [selectedInterface, setSelectedInterface] = useState<string>('');
  const [connections, setConnections] = useState<MikrotikPppoeConnection[]>([]);
  const [connInfo, setConnInfo] = useState({ total: 0, active: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [trafficHistory, setTrafficHistory] = useState<TrafficSample[]>([]);
  const [liveTraffic, setLiveTraffic] = useState<{ rx: number; tx: number; rx_rate: number; tx_rate: number } | null>(null);
  const [polling, setPolling] = useState(false);
  const [lastUpdate, setLastUpdate] = useState<string>('');
  const pollRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    (async () => {
      const data = await api.getRouters();
      const active = (data as MikrotikRouter[]).filter((r) => r.is_active);
      setRouters(active);
      if (active.length > 0 && !selectedRouter) {
        setSelectedRouter(active[0].id);
      }
      setLoading(false);
    })();
  }, []);

  const fetchSystem = useCallback(async (routerId: string) => {
    const res = await api.getSystemResources(routerId);
    if (res.success && res.data) {
      setSystem(res.data);
      setError(null);
    } else {
      setError(res.error || 'Gagal mengambil data sistem');
      setSystem(null);
    }
  }, []);

  const fetchInterfaces = useCallback(async (routerId: string) => {
    const res = await api.getInterfaces(routerId);
    if (res.success && res.data) {
      setInterfaces(res.data);
      if (res.data.length > 0 && !selectedInterface) {
        const firstRunning = res.data.find((i) => i.running) || res.data[0];
        setSelectedInterface(firstRunning.name);
      }
    }
  }, []);

  const fetchConnections = useCallback(async (routerId: string) => {
    const res = await api.getPppoeConnections(routerId);
    if (res.success) {
      setConnections(res.data);
      setConnInfo({ total: res.total, active: res.active });
    }
  }, []);

  const fetchTraffic = useCallback(async (routerId: string, iface: string) => {
    const res = await api.getInterfaceTraffic(routerId, iface);
    if (res.success && res.data && res.data.length > 0) {
      const d = res.data[0];
      const now = new Date().toLocaleTimeString('id-ID');
      const sample: TrafficSample = {
        time: now,
        rx: d.rx_byte,
        tx: d.tx_byte,
        rx_rate: d.rx_rate || 0,
        tx_rate: d.tx_rate || 0,
      };
      setLiveTraffic({ rx: d.rx_byte, tx: d.tx_byte, rx_rate: d.rx_rate || 0, tx_rate: d.tx_rate || 0 });
      setTrafficHistory((prev) => [...prev.slice(-29), sample]);
      setLastUpdate(formatDateTime(new Date().toISOString()));
    }
  }, []);

  // Initial fetch when router changes
  useEffect(() => {
    if (!selectedRouter) return;
    setSystem(null);
    setInterfaces([]);
    setConnections([]);
    setTrafficHistory([]);
    setLiveTraffic(null);
    setSelectedInterface('');
    setError(null);
    fetchSystem(selectedRouter);
    fetchInterfaces(selectedRouter);
    fetchConnections(selectedRouter);
  }, [selectedRouter]);

  // Polling for traffic + system
  useEffect(() => {
    if (!polling || !selectedRouter || !selectedInterface) return;
    fetchTraffic(selectedRouter, selectedInterface);
    pollRef.current = setInterval(() => {
      fetchTraffic(selectedRouter, selectedInterface);
      fetchSystem(selectedRouter);
    }, 2000);
    return () => {
      if (pollRef.current) clearInterval(pollRef.current);
    };
  }, [polling, selectedRouter, selectedInterface]);

  const memUsage = system ? ((system.total_memory - system.free_memory) / system.total_memory) * 100 : 0;
  const hddUsage = system && system.total_hdd > 0 ? ((system.total_hdd - system.free_hdd) / system.total_hdd) * 100 : 0;

  if (loading) {
    return <div className="flex h-full items-center justify-center"><div className="animate-spin rounded-full h-10 w-10 border-4 border-blue-600 border-t-transparent" /></div>;
  }

  if (routers.length === 0) {
    return (
      <div className="space-y-6">
        <h1 className="text-2xl font-bold text-slate-900">Monitoring MikroTik</h1>
        <Card className="p-12 text-center">
          <Server className="mx-auto h-12 w-12 text-slate-300" />
          <p className="mt-4 text-slate-500">Belum ada router aktif. Tambahkan router MikroTik di halaman MikroTik.</p>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Monitoring MikroTik</h1>
          <p className="text-sm text-slate-500">Monitor sistem, traffic, dan koneksi PPPoE secara realtime</p>
        </div>
        <div className="flex items-center gap-3">
          <Select value={selectedRouter} onChange={(e) => setSelectedRouter(e.target.value)} className="min-w-[200px]">
            {routers.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
          </Select>
          <Button variant={polling ? 'secondary' : 'primary'} onClick={() => setPolling(!polling)}>
            {polling ? (
              <><RefreshCw className="h-4 w-4 animate-spin" /> Live</>
            ) : (
              <><Activity className="h-4 w-4" /> Mulai Live</>
            )}
          </Button>
        </div>
      </div>

      {error && (
        <Card className="border-red-200 bg-red-50 p-4">
          <div className="flex items-center gap-2 text-sm text-red-700">
            <AlertCircle className="h-5 w-5 flex-shrink-0" />
            <span>{error}</span>
          </div>
        </Card>
      )}

      {/* System Health Cards */}
      {system && (
        <>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
            <Card className="p-5">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-slate-500">CPU Load</p>
                  <p className="mt-1 text-2xl font-bold text-slate-900">{formatNumber(system.cpu_load, 1)}%</p>
                </div>
                <div className={`flex h-12 w-12 items-center justify-center rounded-xl ${system.cpu_load > 80 ? 'bg-red-50 text-red-600' : system.cpu_load > 50 ? 'bg-yellow-50 text-yellow-600' : 'bg-green-50 text-green-600'}`}>
                  <Cpu className="h-6 w-6" />
                </div>
              </div>
              <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                <div className={`h-full rounded-full transition-all ${system.cpu_load > 80 ? 'bg-red-500' : system.cpu_load > 50 ? 'bg-yellow-500' : 'bg-green-500'}`} style={{ width: `${system.cpu_load}%` }} />
              </div>
            </Card>

            <Card className="p-5">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-slate-500">Memory</p>
                  <p className="mt-1 text-2xl font-bold text-slate-900">{formatNumber(memUsage, 1)}%</p>
                  <p className="text-xs text-slate-500">{formatBytes(system.free_memory)} / {formatBytes(system.total_memory)}</p>
                </div>
                <div className={`flex h-12 w-12 items-center justify-center rounded-xl ${memUsage > 80 ? 'bg-red-50 text-red-600' : memUsage > 50 ? 'bg-yellow-50 text-yellow-600' : 'bg-green-50 text-green-600'}`}>
                  <MemoryStick className="h-6 w-6" />
                </div>
              </div>
              <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                <div className={`h-full rounded-full transition-all ${memUsage > 80 ? 'bg-red-500' : memUsage > 50 ? 'bg-yellow-500' : 'bg-green-500'}`} style={{ width: `${memUsage}%` }} />
              </div>
            </Card>

            <Card className="p-5">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-slate-500">Storage</p>
                  <p className="mt-1 text-2xl font-bold text-slate-900">{system.total_hdd > 0 ? `${formatNumber(hddUsage, 1)}%` : 'N/A'}</p>
                  {system.total_hdd > 0 && <p className="text-xs text-slate-500">{formatBytes(system.free_hdd)} / {formatBytes(system.total_hdd)}</p>}
                </div>
                <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
                  <HardDrive className="h-6 w-6" />
                </div>
              </div>
              {system.total_hdd > 0 && (
                <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                  <div className="h-full rounded-full bg-blue-500 transition-all" style={{ width: `${hddUsage}%` }} />
                </div>
              )}
            </Card>

            <Card className="p-5">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-slate-500">Suhu CPU</p>
                  <p className="mt-1 text-2xl font-bold text-slate-900">{system.cpu_temperature > 0 ? `${formatNumber(system.cpu_temperature, 1)}°C` : 'N/A'}</p>
                  {system.temperature > 0 && <p className="text-xs text-slate-500">Board: {formatNumber(system.temperature, 1)}°C</p>}
                </div>
                <div className={`flex h-12 w-12 items-center justify-center rounded-xl ${system.cpu_temperature > 70 ? 'bg-red-50 text-red-600' : 'bg-green-50 text-green-600'}`}>
                  <Thermometer className="h-6 w-6" />
                </div>
              </div>
            </Card>
          </div>

          {/* System Info */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
            <Card className="p-5 lg:col-span-2">
              <div className="mb-4 flex items-center gap-2">
                <Server className="h-5 w-5 text-blue-600" />
                <h3 className="text-base font-semibold text-slate-900">Informasi Sistem</h3>
              </div>
              <div className="grid grid-cols-2 gap-4 md:grid-cols-3">
                <InfoItem label="Identitas" value={system.identity} />
                <InfoItem label="Platform" value={system.platform} />
                <InfoItem label="Board" value={system.board} />
                <InfoItem label="Arsitektur" value={system.architecture} />
                <InfoItem label="RouterOS" value={system.version} />
                <InfoItem label="Uptime" value={parseUptime(system.uptime)} />
                <InfoItem label="Waktu" value={system.time} />
                <InfoItem label="Tanggal" value={system.date} />
                <InfoItem label="Timezone" value={system.timezone} />
                {system.voltage > 0 && <InfoItem label="Tegangan" value={`${formatNumber(system.voltage, 2)}V`} />}
                {system.fan_speed > 0 && <InfoItem label="Fan Speed" value={`${formatNumber(system.fan_speed, 0)} RPM`} />}
                {system.bad_blocks > 0 && <InfoItem label="Bad Blocks" value={String(system.bad_blocks)} />}
              </div>
            </Card>

            <Card className="p-5">
              <div className="mb-4 flex items-center gap-2">
                <Zap className="h-5 w-5 text-blue-600" />
                <h3 className="text-base font-semibold text-slate-900">Koneksi PPPoE</h3>
              </div>
              <div className="space-y-3">
                <div className="flex items-center justify-between rounded-lg bg-green-50 p-3">
                  <span className="text-sm text-green-700">Aktif</span>
                  <span className="text-xl font-bold text-green-600">{connInfo.active}</span>
                </div>
                <div className="flex items-center justify-between rounded-lg bg-slate-50 p-3">
                  <span className="text-sm text-slate-600">Total Secret</span>
                  <span className="text-xl font-bold text-slate-700">{connInfo.total}</span>
                </div>
                <div className="flex items-center justify-between rounded-lg bg-blue-50 p-3">
                  <span className="text-sm text-blue-700">Offline</span>
                  <span className="text-xl font-bold text-blue-600">{Math.max(0, connInfo.total - connInfo.active)}</span>
                </div>
              </div>
            </Card>
          </div>
        </>
      )}

      {/* Realtime Traffic */}
      <Card>
        <div className="flex flex-col gap-3 border-b border-slate-200 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2">
            <Activity className="h-5 w-5 text-blue-600" />
            <h3 className="text-base font-semibold text-slate-900">Traffic Realtime</h3>
            {lastUpdate && <span className="text-xs text-slate-400">Update: {lastUpdate}</span>}
          </div>
          <div className="flex items-center gap-2">
            <Select value={selectedInterface} onChange={(e) => { setSelectedInterface(e.target.value); setTrafficHistory([]); }} className="min-w-[160px]">
              {interfaces.map((i) => <option key={i.name} value={i.name}>{i.name} ({i.type})</option>)}
            </Select>
          </div>
        </div>

        {liveTraffic && (
          <div className="grid grid-cols-2 gap-4 p-5">
            <div className="rounded-xl bg-green-50 p-4">
              <div className="flex items-center gap-2 text-green-700">
                <ArrowDown className="h-5 w-5" />
                <span className="text-sm font-medium">Download (RX)</span>
              </div>
              <p className="mt-2 text-2xl font-bold text-green-600">{formatBitRate(liveTraffic.rx_rate)}</p>
              <p className="text-xs text-green-600">Total: {formatBytes(liveTraffic.rx)}</p>
            </div>
            <div className="rounded-xl bg-blue-50 p-4">
              <div className="flex items-center gap-2 text-blue-700">
                <ArrowUp className="h-5 w-5" />
                <span className="text-sm font-medium">Upload (TX)</span>
              </div>
              <p className="mt-2 text-2xl font-bold text-blue-600">{formatBitRate(liveTraffic.tx_rate)}</p>
              <p className="text-xs text-blue-600">Total: {formatBytes(liveTraffic.tx)}</p>
            </div>
          </div>
        )}

        <div className="p-5 pt-0">
          {trafficHistory.length > 1 ? (
            <ResponsiveContainer width="100%" height={280}>
              <AreaChart data={trafficHistory}>
                <defs>
                  <linearGradient id="rxGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#22c55e" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="#22c55e" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="txGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#3b82f6" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="#3b82f6" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                <XAxis dataKey="time" stroke="#64748b" fontSize={11} />
                <YAxis stroke="#64748b" fontSize={11} tickFormatter={(v) => formatBitRate(v).replace(/\.\d+/, '')} />
                <Tooltip formatter={(v) => formatBitRate(Number(v))} />
                <Legend />
                <Area type="monotone" dataKey="rx_rate" name="Download" stroke="#22c55e" fill="url(#rxGrad)" strokeWidth={2} />
                <Area type="monotone" dataKey="tx_rate" name="Upload" stroke="#3b82f6" fill="url(#txGrad)" strokeWidth={2} />
              </AreaChart>
            </ResponsiveContainer>
          ) : (
            <div className="flex h-[280px] items-center justify-center text-sm text-slate-400">
              {polling ? 'Menunggu data...' : 'Klik "Mulai Live" untuk melihat traffic realtime'}
            </div>
          )}
        </div>
      </Card>

      {/* Interface List */}
      {interfaces.length > 0 && (
        <Card>
          <div className="border-b border-slate-200 px-5 py-4">
            <div className="flex items-center gap-2">
              <Wifi className="h-5 w-5 text-blue-600" />
              <h3 className="text-base font-semibold text-slate-900">Daftar Interface</h3>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-left text-xs font-semibold uppercase text-slate-500">
                  <th className="px-4 py-3">Nama</th>
                  <th className="px-4 py-3">Tipe</th>
                  <th className="px-4 py-3">MAC Address</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">RX</th>
                  <th className="px-4 py-3 text-right">TX</th>
                  <th className="px-4 py-3 text-right">MTU</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {interfaces.map((i) => (
                  <tr key={i.name} className="hover:bg-slate-50">
                    <td className="px-4 py-3 text-sm font-medium text-slate-900">{i.name}</td>
                    <td className="px-4 py-3 text-sm text-slate-600">{i.type}</td>
                    <td className="px-4 py-3 text-sm text-slate-500">{i.mac_address || '-'}</td>
                    <td className="px-4 py-3">
                      {i.disabled ? (
                        <Badge color="red">Disabled</Badge>
                      ) : i.running ? (
                        <Badge color="green">Running</Badge>
                      ) : (
                        <Badge color="gray">Stopped</Badge>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right text-sm text-green-600">{formatBytes(i.rx_byte)}</td>
                    <td className="px-4 py-3 text-right text-sm text-blue-600">{formatBytes(i.tx_byte)}</td>
                    <td className="px-4 py-3 text-right text-sm text-slate-600">{i.actual_mtu}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* PPPoE Connections */}
      {connections.length > 0 && (
        <Card>
          <div className="border-b border-slate-200 px-5 py-4">
            <div className="flex items-center gap-2">
              <Gauge className="h-5 w-5 text-blue-600" />
              <h3 className="text-base font-semibold text-slate-900">Koneksi PPPoE Aktif ({connections.length})</h3>
            </div>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-left text-xs font-semibold uppercase text-slate-500">
                  <th className="px-4 py-3">Username</th>
                  <th className="px-4 py-3">IP Address</th>
                  <th className="px-4 py-3">Uptime</th>
                  <th className="px-4 py-3 text-right">RX</th>
                  <th className="px-4 py-3 text-right">TX</th>
                  <th className="px-4 py-3">Caller ID</th>
                  <th className="px-4 py-3">Profile</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {connections.map((c) => (
                  <tr key={c.name} className="hover:bg-slate-50">
                    <td className="px-4 py-3 text-sm font-medium text-slate-900">{c.name}</td>
                    <td className="px-4 py-3 text-sm text-slate-600">{c.address}</td>
                    <td className="px-4 py-3 text-sm text-slate-600">{c.uptime}</td>
                    <td className="px-4 py-3 text-right text-sm text-green-600">{formatBytes(c.rx_byte)}</td>
                    <td className="px-4 py-3 text-right text-sm text-blue-600">{formatBytes(c.tx_byte)}</td>
                    <td className="px-4 py-3 text-sm text-slate-500">{c.caller_id}</td>
                    <td className="px-4 py-3"><Badge color="blue">{c.profile}</Badge></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}

function InfoItem({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-xs text-slate-500">{label}</p>
      <p className="text-sm font-medium text-slate-900">{value || '-'}</p>
    </div>
  );
}
