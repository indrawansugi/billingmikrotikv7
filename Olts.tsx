import { useEffect, useState, useRef } from 'react';
import { MapContainer, TileLayer, Marker, Popup, Polyline, useMap } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Network, Boxes, Map as MapIcon, Cable, Layers } from 'lucide-react';
import { api } from '@/lib/api';
import type { Olt, Odp, Customer, CableRoute } from '@/types';
import Card from '@/components/ui/Card';
import Badge from '@/components/ui/Badge';

// Fix Leaflet default icon
delete (L.Icon.Default.prototype as unknown as { _getIconUrl?: unknown })._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
  iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
  shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
});

// Custom icons
const createIcon = (color: string, type: string) =>
  L.divIcon({
    html: `<div style="background:${color};width:28px;height:28px;border-radius:50%;border:3px solid white;box-shadow:0 2px 6px rgba(0,0,0,0.3);display:flex;align-items:center;justify-content:center;color:white;font-size:10px;font-weight:bold;">${type}</div>`,
    className: '',
    iconSize: [28, 28],
    iconAnchor: [14, 14],
  });

const oltIcon = createIcon('#3b82f6', 'OLT');
const odpIcon = createIcon('#14b8a6', 'ODP');
const custIcon = createIcon('#f59e0b', 'C');

function MapBounds({ points }: { points: [number, number][] }) {
  const map = useMap();
  useEffect(() => {
    if (points.length > 0) {
      const bounds = L.latLngBounds(points);
      map.fitBounds(bounds, { padding: [50, 50] });
    }
  }, [map, points]);
  return null;
}

export default function NetworkMap() {
  const [olts, setOlts] = useState<Olt[]>([]);
  const [odps, setOdps] = useState<Odp[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [routes, setRoutes] = useState<CableRoute[]>([]);
  const [loading, setLoading] = useState(true);
  const [showOlt, setShowOlt] = useState(true);
  const [showOdp, setShowOdp] = useState(true);
  const [showCustomers, setShowCustomers] = useState(true);
  const [showCables, setShowCables] = useState(true);
  const mapRef = useRef<L.Map | null>(null);

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    const [oltData, odpData, custData, routeData] = await Promise.all([
      api.getOlts(),
      api.getOdp(),
      api.getCustomers(),
      api.getCableRoutes(),
    ]);
    setOlts(oltData as Olt[]);
    setOdps(odpData as Odp[]);
    setCustomers(custData as Customer[]);
    setRoutes(routeData as CableRoute[]);
    setLoading(false);
  };

  // Build cable lines
  const cableLines: { positions: [number, number][]; route: CableRoute }[] = [];
  for (const route of routes) {
    const fromCoord = getCoord(route.from_type, route.from_id);
    const toCoord = getCoord(route.to_type, route.to_id);
    if (fromCoord && toCoord) {
      cableLines.push({ positions: [fromCoord, toCoord], route });
    }
  }

  function getCoord(type: string, id: string): [number, number] | null {
    if (type === 'olt') {
      const olt = olts.find((o) => o.id === id);
      return olt?.latitude && olt?.longitude ? [olt.latitude, olt.longitude] : null;
    }
    if (type === 'odp') {
      const odp = odps.find((o) => o.id === id);
      return odp?.latitude && odp?.longitude ? [odp.latitude, odp.longitude] : null;
    }
    if (type === 'customer') {
      const c = customers.find((cu) => cu.id === id);
      return c?.latitude && c?.longitude ? [c.latitude, c.longitude] : null;
    }
    return null;
  }

  const allPoints: [number, number][] = [
    ...(showOlt ? olts.filter((o) => o.latitude && o.longitude).map((o) => [o.latitude!, o.longitude!] as [number, number]) : []),
    ...(showOdp ? odps.filter((o) => o.latitude && o.longitude).map((o) => [o.latitude!, o.longitude!] as [number, number]) : []),
    ...(showCustomers ? customers.filter((c) => c.latitude && c.longitude).map((c) => [c.latitude!, c.longitude!] as [number, number]) : []),
  ];

  if (loading) {
    return <div className="flex h-full items-center justify-center"><div className="animate-spin rounded-full h-10 w-10 border-4 border-blue-600 border-t-transparent" /></div>;
  }

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Peta Jaringan</h1>
        <p className="text-sm text-slate-500">Visualisasi topologi jaringan dengan jalur kabel</p>
      </div>

      {/* Layer toggles */}
      <Card className="p-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2 text-sm text-slate-600"><Layers className="h-4 w-4" /> Layer:</div>
          <button
            onClick={() => setShowOlt(!showOlt)}
            className={`flex items-center gap-2 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${showOlt ? 'bg-blue-100 text-blue-700' : 'bg-slate-100 text-slate-400'}`}
          >
            <Network className="h-4 w-4" /> OLT ({olts.length})
          </button>
          <button
            onClick={() => setShowOdp(!showOdp)}
            className={`flex items-center gap-2 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${showOdp ? 'bg-teal-100 text-teal-700' : 'bg-slate-100 text-slate-400'}`}
          >
            <Boxes className="h-4 w-4" /> ODP ({odps.length})
          </button>
          <button
            onClick={() => setShowCustomers(!showCustomers)}
            className={`flex items-center gap-2 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${showCustomers ? 'bg-orange-100 text-orange-700' : 'bg-slate-100 text-slate-400'}`}
          >
            <MapIcon className="h-4 w-4" /> Pelanggan ({customers.length})
          </button>
          <button
            onClick={() => setShowCables(!showCables)}
            className={`flex items-center gap-2 rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${showCables ? 'bg-purple-100 text-purple-700' : 'bg-slate-100 text-slate-400'}`}
          >
            <Cable className="h-4 w-4" /> Jalur Kabel ({routes.length})
          </button>
        </div>
      </Card>

      <Card className="overflow-hidden">
        <div style={{ height: '600px' }}>
          {allPoints.length === 0 ? (
            <div className="flex h-full items-center justify-center text-slate-500">
              <div className="text-center">
                <MapIcon className="mx-auto h-12 w-12 text-slate-300" />
                <p className="mt-4">Belum ada titik jaringan dengan koordinat. Tambahkan latitude/longitude pada OLT, ODP, atau pelanggan.</p>
              </div>
            </div>
          ) : (
            <MapContainer center={[-6.2, 106.8]} zoom={12} style={{ height: '100%', width: '100%' }} ref={(m) => { mapRef.current = m; }}>
              <TileLayer
                url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
                attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
              />
              <MapBounds points={allPoints} />

              {/* Cable routes */}
              {showCables && cableLines.map((line, i) => (
                <Polyline
                  key={i}
                  positions={line.positions}
                  pathOptions={{
                    color: line.route.cable_type === 'fiber' ? '#3b82f6' : line.route.cable_type === 'copper' ? '#f97316' : '#a855f7',
                    weight: 3,
                    opacity: 0.7,
                    dashArray: line.route.cable_type === 'wireless' ? '10,5' : undefined,
                  }}
                >
                  <Popup>
                    <div className="text-sm">
                      <p className="font-semibold">{line.route.name}</p>
                      <p>Tipe: {line.route.cable_type}</p>
                      <p>Core: {line.route.core_count}</p>
                      {line.route.length !== null && <p>Panjang: {line.route.length}m</p>}
                      {line.route.attenuation !== null && <p>Redaman: {line.route.attenuation}dB</p>}
                    </div>
                  </Popup>
                </Polyline>
              ))}

              {/* OLT markers */}
              {showOlt && olts.filter((o) => o.latitude && o.longitude).map((olt) => (
                <Marker key={olt.id} position={[olt.latitude!, olt.longitude!]} icon={oltIcon}>
                  <Popup>
                    <div className="text-sm">
                      <p className="font-semibold text-blue-600">OLT: {olt.name}</p>
                      <p>Brand: {olt.brand}</p>
                      <p>Port: {olt.port_count}</p>
                      {olt.location && <p>Lokasi: {olt.location}</p>}
                    </div>
                  </Popup>
                </Marker>
              ))}

              {/* ODP markers */}
              {showOdp && odps.filter((o) => o.latitude && o.longitude).map((odp) => (
                <Marker key={odp.id} position={[odp.latitude!, odp.longitude!]} icon={odpIcon}>
                  <Popup>
                    <div className="text-sm">
                      <p className="font-semibold text-teal-600">ODP: {odp.name}</p>
                      <p>Kode: {odp.odp_code}</p>
                      <p>Splitter: {odp.splitter_ratio}</p>
                      <p>Port: {odp.used_ports}/{odp.port_count} terpakai</p>
                      {odp.location && <p>Lokasi: {odp.location}</p>}
                    </div>
                  </Popup>
                </Marker>
              ))}

              {/* Customer markers */}
              {showCustomers && customers.filter((c) => c.latitude && c.longitude).map((c) => (
                <Marker key={c.id} position={[c.latitude!, c.longitude!]} icon={custIcon}>
                  <Popup>
                    <div className="text-sm">
                      <p className="font-semibold text-orange-600">{c.name}</p>
                      <p>Kode: {c.customer_code}</p>
                      <p>Status: <Badge color={c.status === 'online' ? 'green' : c.status === 'offline' ? 'red' : 'gray'}>{c.status}</Badge></p>
                      {c.address && <p>Alamat: {c.address}</p>}
                    </div>
                  </Popup>
                </Marker>
              ))}
            </MapContainer>
          )}
        </div>
      </Card>
    </div>
  );
}
