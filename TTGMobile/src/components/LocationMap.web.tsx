import { useEffect, useRef, useState } from 'react';
import type { LayerGroup, LeafletMouseEvent, Map as LeafletMap } from 'leaflet';
import 'leaflet/dist/leaflet.css';

import type { LocationMapProps } from '../data/lipa-map';
import type { MapPoint } from '../data/places';

const latLng = ({ latitude, longitude }: MapPoint): [number, number] => [latitude, longitude];

export default function LocationMap({ boundary, pins, pickedPoint, userPoint, onPick, onSelect }: LocationMapProps) {
  const container = useRef<HTMLDivElement>(null);
  const [state, setState] = useState<{ map: LeafletMap; markers: LayerGroup; leaflet: typeof import('leaflet') }>();
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    let map: LeafletMap | undefined;
    let observer: ResizeObserver | undefined;
    import('leaflet').then((leaflet) => {
      if (!active || !container.current) return;
      const bounds = leaflet.latLngBounds(latLng(boundary.southWest), latLng(boundary.northEast));
      map = leaflet.map(container.current, { maxBounds: bounds.pad(0.15), maxBoundsViscosity: 1, minZoom: 10 });
      const instance = map;
      instance.fitBounds(bounds, { padding: [10, 10], animate: false });
      leaflet.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors', maxZoom: 19,
      }).on('tileerror', () => { if (active) setError('Base map tiles are unavailable.'); })
        .on('tileload', () => { if (active) setError(''); }).addTo(instance);
      leaflet.polygon(boundary.outsideMask.map((ring) => ring.map(latLng)), {
        stroke: false, fillColor: '#FFF', fillOpacity: 0.65, interactive: false,
      }).addTo(instance);
      boundary.polygons.forEach((polygon) => leaflet.polygon(polygon.map((ring) => ring.map(latLng)), {
        color: '#593BFA', weight: 2, fillOpacity: 0.1, interactive: false,
      }).addTo(instance));
      observer = new ResizeObserver(() => instance.invalidateSize());
      observer.observe(container.current);
      setState({ map: instance, markers: leaflet.layerGroup().addTo(instance), leaflet });
    }).catch(() => { if (active) setError('Could not open the map.'); });
    return () => { active = false; observer?.disconnect(); map?.remove(); };
  }, [attempt, boundary]);

  useEffect(() => {
    if (!state || !onPick) return;
    const pick = (event: LeafletMouseEvent) => onPick({ latitude: event.latlng.lat, longitude: event.latlng.lng });
    state.map.on('click', pick);
    return () => { state.map.off('click', pick); };
  }, [onPick, state]);

  useEffect(() => {
    if (!state) return;
    const { leaflet, markers } = state;
    const dot = (point: MapPoint, color: string, interactive: boolean) => leaflet.circleMarker(latLng(point), {
      color: '#FFF', fillColor: color, fillOpacity: 1, radius: 8, weight: 2, interactive,
    }).addTo(markers);
    markers.clearLayers();
    pins?.forEach((pin) => {
      const label = document.createElement('span');
      label.textContent = pin.name;
      const select = () => onSelect?.(pin.id);
      const marker = dot(pin.point, pin.color, true).bindTooltip(label).on('click', select);
      const element = marker.getElement();
      element?.setAttribute('tabindex', '0');
      element?.setAttribute('role', 'button');
      element?.setAttribute('aria-label', pin.name);
      element?.addEventListener('keydown', (event) => {
        if (event instanceof KeyboardEvent && (event.key === 'Enter' || event.key === ' ')) {
          event.preventDefault();
          select();
        }
      });
    });
    if (pickedPoint) dot(pickedPoint, '#593BFA', false);
    if (userPoint) dot(userPoint, '#1576CE', false);
  }, [onSelect, pickedPoint, pins, state, userPoint]);

  useEffect(() => {
    if (state && userPoint) state.map.setView(latLng(userPoint), 14);
  }, [state, userPoint]);

  return (
    <div style={{ position: 'relative', flex: 1, minHeight: 0, backgroundColor: '#EEEAF8' }}>
      <div ref={container} style={{ position: 'absolute', inset: 0 }} />
      {(!state || error) && (
        <div role="status" style={{ position: 'absolute', left: 44, top: 8, background: '#FFF', padding: 8, zIndex: 500 }}>
          {error || 'Loading map…'}
          {error && !state && <button type="button" onClick={() => { setError(''); setAttempt((value) => value + 1); }}>Retry</button>}
        </div>
      )}
    </div>
  );
}
