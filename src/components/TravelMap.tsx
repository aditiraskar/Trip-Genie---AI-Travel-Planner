import React, { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Car, Footprints, Navigation, Route, TrainFront } from 'lucide-react';
import { ItineraryStop } from '../types/trip';

interface TravelMapProps {
  center: { lat: number; lng: number };
  stops: Array<ItineraryStop & { dayNumber: number; orderInDay: number }>;
  selectedStopId: string | null;
  onSelectStop: (stopId: string | null) => void;
  activeDayNumber: number | 'all';
}

type TravelMode = 'DRIVING' | 'WALKING' | 'TRANSIT';

interface RouteSummary {
  distanceMeters: number;
  durationMillis: number;
}

const DAY_COLORS = [
  '#0284C7', // ocean azure
  '#0D9488', // emerald teal
  '#EA580C', // sunlit coral
  '#4F46E5', // royal indigo
  '#D97706', // golden amber
  '#0F3D5E', // deep sapphire
];

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export const TravelMap: React.FC<TravelMapProps> = ({
  center,
  stops,
  selectedStopId,
  onSelectStop,
  activeDayNumber,
}) => {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);
  const routeLayerRef = useRef<L.LayerGroup | null>(null);
  const markerByIdRef = useRef<Record<string, L.Marker>>({});
  const onSelectStopRef = useRef(onSelectStop);
  onSelectStopRef.current = onSelectStop;

  const [travelMode, setTravelMode] = useState<TravelMode>('DRIVING');
  const [routeSummary, setRouteSummary] = useState<RouteSummary | null>(null);
  const [routeLoading, setRouteLoading] = useState(false);
  const [routeError, setRouteError] = useState<string | null>(null);

  // Initialize Leaflet map once
  useEffect(() => {
    if (!mapContainerRef.current || mapInstanceRef.current) return;

    const map = L.map(mapContainerRef.current, {
      center: [center.lat, center.lng],
      zoom: 12,
      zoomControl: true,
    });

    const osmTiles = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(map);

    let switchedToFallback = false;
    osmTiles.on('tileerror', () => {
      if (switchedToFallback) return;
      switchedToFallback = true;
      map.removeLayer(osmTiles);
      L.tileLayer(
        'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}',
        {
          attribution: 'Tiles &copy; Esri &mdash; OpenStreetMap contributors',
          maxZoom: 19,
        }
      ).addTo(map);
    });

    const routeLayer = L.layerGroup().addTo(map);
    const markersLayer = L.layerGroup().addTo(map);

    map.on('click', () => {
      onSelectStopRef.current(null);
    });

    mapInstanceRef.current = map;
    routeLayerRef.current = routeLayer;
    markersLayerRef.current = markersLayer;

    return () => {
      map.remove();
      mapInstanceRef.current = null;
      routeLayerRef.current = null;
      markersLayerRef.current = null;
      markerByIdRef.current = {};
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Render numbered markers for stops
  const stopsBoundsKey = useMemo(
    () => stops.map((s) => `${s.id}:${s.lat.toFixed(4)},${s.lng.toFixed(4)}`).join('|'),
    [stops]
  );

  useEffect(() => {
    const map = mapInstanceRef.current;
    const markersLayer = markersLayerRef.current;
    if (!map || !markersLayer) return;

    markersLayer.clearLayers();
    markerByIdRef.current = {};

    if (stops.length === 0) {
      map.setView([center.lat, center.lng], 12);
      return;
    }

    const latLngs: L.LatLngExpression[] = [];

    stops.forEach((stop, idx) => {
      const color = DAY_COLORS[(stop.dayNumber - 1) % DAY_COLORS.length];
      const isSelected = selectedStopId === stop.id;
      const size = isSelected ? 34 : 28;
      const bgColor = isSelected ? '#EA580C' : color;

      const icon = L.divIcon({
        className: 'tripgenie-leaflet-marker',
        html: `<div style="width:${size}px;height:${size}px;border-radius:9999px;background:${bgColor};color:#fff;border:2px solid #fff;display:flex;align-items:center;justify-content:center;font-family:var(--font-mono,monospace);font-size:12px;font-weight:700;box-shadow:0 3px 8px rgba(11,29,58,0.32);cursor:pointer;transform:translate(-50%,-50%);">${stop.orderInDay}</div>`,
        iconSize: [0, 0],
        iconAnchor: [0, 0],
      });

      const osmUrl =
        stop.googleMapsUri ||
        `https://www.openstreetmap.org/?mlat=${stop.lat}&mlon=${stop.lng}#map=16/${stop.lat}/${stop.lng}`;
      const directionsUrl = `https://www.openstreetmap.org/directions?to=${stop.lat},${stop.lng}`;

      const popupHtml = `
        <div style="min-width:190px;max-width:240px;font-family:var(--font-sans,sans-serif);color:#0B1D3A;">
          <div style="font-size:11px;color:#64748B;margin-bottom:2px;">Day ${stop.dayNumber} · ${escapeHtml(stop.startTime)}</div>
          <div style="font-size:13px;font-weight:700;line-height:1.3;margin-bottom:4px;">${escapeHtml(stop.name)}</div>
          ${stop.address ? `<div style="font-size:11px;color:#475569;line-height:1.35;margin-bottom:6px;">${escapeHtml(stop.address)}</div>` : ''}
          <div style="display:flex;gap:12px;font-size:11px;font-weight:600;">
            <a href="${escapeHtml(osmUrl)}" target="_blank" rel="noopener noreferrer" style="color:#0284C7;text-decoration:none;">OpenStreetMap ↗</a>
            <a href="${escapeHtml(directionsUrl)}" target="_blank" rel="noopener noreferrer" style="color:#0F3D5E;text-decoration:none;">Directions ↗</a>
          </div>
        </div>
      `;

      const marker = L.marker([stop.lat, stop.lng], {
        icon,
        zIndexOffset: isSelected ? 1000 : idx,
      });

      marker.bindPopup(popupHtml, { offset: [0, -14] });
      marker.on('click', (e) => {
        L.DomEvent.stopPropagation(e);
        onSelectStopRef.current(stop.id);
      });

      marker.addTo(markersLayer);
      markerByIdRef.current[stop.id] = marker;
      latLngs.push([stop.lat, stop.lng]);
    });

    if (latLngs.length === 1) {
      map.setView(latLngs[0], 14);
    } else if (latLngs.length > 1) {
      const bounds = L.latLngBounds(latLngs);
      map.fitBounds(bounds, { padding: [42, 42] });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stopsBoundsKey, selectedStopId, center.lat, center.lng]);

  // Smooth pan + open popup when selectedStopId changes
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map || !selectedStopId) return;
    const target = stops.find((s) => s.id === selectedStopId);
    const marker = markerByIdRef.current[selectedStopId];
    if (target) {
      map.panTo([target.lat, target.lng], { animate: true });
    }
    if (marker && !marker.isPopupOpen()) {
      marker.openPopup();
    }
  }, [selectedStopId, stops]);

  // Stops used for route calculation
  const routeStops = useMemo(() => {
    if (activeDayNumber === 'all') {
      return stops.filter((s) => s.dayNumber === 1).slice(0, 10);
    }
    return stops.slice(0, 10);
  }, [stops, activeDayNumber]);

  const routeRequestKey = useMemo(() => {
    if (routeStops.length < 2) return '';
    return `${routeStops.map((s) => `${s.lng.toFixed(5)},${s.lat.toFixed(5)}`).join(';')}:${travelMode}`;
  }, [routeStops, travelMode]);

  useEffect(() => {
    const routeLayer = routeLayerRef.current;
    if (!routeLayer) return;

    if (!routeRequestKey) {
      routeLayer.clearLayers();
      setRouteSummary(null);
      setRouteError(null);
      setRouteLoading(false);
      return;
    }

    const coordsParam = routeStops
      .map((s) => `${s.lng.toFixed(5)},${s.lat.toFixed(5)}`)
      .join(';');

    const controller = new AbortController();
    let cancelled = false;

    setRouteLoading(true);
    setRouteError(null);

    fetch(
      `/api/route?coords=${encodeURIComponent(coordsParam)}&mode=${encodeURIComponent(travelMode)}`,
      { signal: controller.signal }
    )
      .then(async (res) => {
        const data = (await res.json()) as {
          distanceMeters?: number;
          durationMillis?: number;
          path?: [number, number][];
          error?: string;
        };
        if (!res.ok || !Array.isArray(data.path)) {
          throw new Error(data.error || 'Route unavailable');
        }
        return data;
      })
      .then((data) => {
        if (cancelled) return;
        routeLayer.clearLayers();
        if (data.path && data.path.length >= 2) {
          L.polyline(data.path, {
            color: '#0284C7',
            weight: 4.5,
            opacity: 0.9,
            lineJoin: 'round',
          }).addTo(routeLayer);
        }
        setRouteSummary({
          distanceMeters: data.distanceMeters ?? 0,
          durationMillis: data.durationMillis ?? 0,
        });
        setRouteLoading(false);
      })
      .catch(() => {
        if (cancelled) return;
        setRouteLoading(false);
        setRouteError('Route preview unavailable');
      });

    return () => {
      cancelled = true;
      controller.abort();
    };
  }, [routeRequestKey, routeStops, travelMode]);

  const directionsLinkForDay = useMemo(() => {
    if (routeStops.length < 2) return null;
    const engine =
      travelMode === 'WALKING' ? 'fossgis_osrm_foot' : 'fossgis_osrm_car';
    const routeStr = routeStops.map((s) => `${s.lat},${s.lng}`).join(';');
    return `https://www.openstreetmap.org/directions?engine=${engine}&route=${encodeURIComponent(
      routeStr
    )}`;
  }, [routeStops, travelMode]);

  return (
    <div className="bg-white border border-[#DCE5F0] rounded-xl overflow-hidden flex flex-col h-full shadow-xs">
      {/* Map toolbar */}
      <div className="px-4 py-3 border-b border-[#DCE5F0] flex flex-wrap items-center justify-between gap-3 bg-gradient-to-r from-[#F0F7FF] to-[#F2FBF9]">
        <div className="flex items-center gap-2 text-xs text-slate-600">
          <Route className="w-4 h-4 text-[#0284C7] shrink-0" />
          <span className="font-semibold text-[#0B1D3A]">
            {activeDayNumber === 'all' ? 'Day 1 Route' : `Day ${activeDayNumber} Route`}
          </span>
          {routeLoading ? (
            <span className="text-slate-500">· Calculating distance...</span>
          ) : routeSummary ? (
            <span className="font-mono tabular-nums text-slate-700">
              · {(routeSummary.distanceMeters / 1000).toFixed(1)} km ·{' '}
              {Math.max(1, Math.round(routeSummary.durationMillis / 60000))} min
            </span>
          ) : routeError ? (
            <span className="text-amber-700">· {routeError}</span>
          ) : null}
        </div>

        <div className="flex items-center gap-2">
          <div className="flex items-center bg-white/80 border border-[#DCE5F0] p-0.5 rounded-lg">
            {(
              [
                { mode: 'DRIVING' as const, label: 'Drive', icon: Car },
                { mode: 'WALKING' as const, label: 'Walk', icon: Footprints },
                { mode: 'TRANSIT' as const, label: 'Transit', icon: TrainFront },
              ] as const
            ).map(({ mode, label, icon: Icon }) => (
              <button
                key={mode}
                type="button"
                onClick={() => setTravelMode(mode)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md flex items-center gap-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  travelMode === mode
                    ? 'bg-[#0F3D5E] text-white shadow-xs'
                    : 'text-slate-600 hover:text-[#0B1D3A]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{label}</span>
              </button>
            ))}
          </div>

          {directionsLinkForDay && (
            <a
              href={directionsLinkForDay}
              target="_blank"
              rel="noopener noreferrer"
              className="px-2.5 py-1.5 text-xs font-medium text-[#0284C7] bg-sky-50 border border-sky-200/70 hover:bg-[#0284C7] hover:text-white rounded-lg inline-flex items-center gap-1 transition-colors whitespace-nowrap shrink-0"
            >
              <Navigation className="w-3.5 h-3.5" />
              <span>Open Route</span>
            </a>
          )}
        </div>
      </div>

      {/* Leaflet Map Canvas */}
      <div className="relative w-full h-[520px] lg:h-[calc(100vh-220px)] min-h-[480px] z-0">
        <div ref={mapContainerRef} className="w-full h-full" />
      </div>
    </div>
  );
};
