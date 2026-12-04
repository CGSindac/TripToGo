import { useEffect, useMemo, useRef, useState } from 'react';
import { Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { WebView } from 'react-native-webview';

import type { CityBoundary, LocationMapProps } from '../data/lipa-map';

const attributionUrl = 'https://www.openstreetmap.org/copyright';

function mapHtml(boundary: CityBoundary) {
  return `<!doctype html><html><head>
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css"
      integrity="sha256-p4NxAoJBhIIN+hmNHrzRCf9tD/miZyoHS5obTRR9BMY=" crossorigin="anonymous">
    <style>
      body { margin: 0; font: 14px system-ui; }
      #map { position: absolute; inset: 0; background: #eeeaf8; }
      #status { position: absolute; z-index: 500; top: 8px; left: 52px; background: white; padding: 6px; }
    </style>
    </head><body><div id="map" aria-label="Lipa City map"></div>
    <div id="status" role="status" hidden>Map tiles are unavailable.</div>
    <script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"
      integrity="sha256-20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo=" crossorigin="anonymous"></script>
    <script>
      const send = (message) => window.ReactNativeWebView.postMessage(JSON.stringify(message));
      if (!window.L) {
        send({ type: 'error' });
      } else {
        const boundary = ${JSON.stringify(boundary)};
        const latLng = (point) => [point.latitude, point.longitude];
        const bounds = L.latLngBounds(latLng(boundary.southWest), latLng(boundary.northEast));
        const map = L.map('map', { maxBounds: bounds.pad(0.15), maxBoundsViscosity: 1, minZoom: 10 });
        map.fitBounds(bounds, { padding: [10, 10], animate: false });
        const status = document.getElementById('status');
        L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
          attribution: '&copy; <a href="${attributionUrl}">OpenStreetMap</a> contributors', maxZoom: 19,
        }).on('tileerror', () => { status.hidden = false; })
          .on('tileload', () => { status.hidden = true; }).addTo(map);
        L.polygon(boundary.outsideMask.map((ring) => ring.map(latLng)), {
          stroke: false, fillColor: '#fff', fillOpacity: 0.65, interactive: false,
        }).addTo(map);
        boundary.polygons.forEach((polygon) => L.polygon(polygon.map((ring) => ring.map(latLng)), {
          color: '#593BFA', weight: 2, fillOpacity: 0.1, interactive: false,
        }).addTo(map));

        const markers = L.layerGroup().addTo(map);
        const dot = (point, color, interactive = false) => L.circleMarker(latLng(point), {
          radius: 8, color: '#fff', weight: 2, fillColor: color, fillOpacity: 1, interactive,
        }).addTo(markers);
        let previousUserPoint;
        window.updateMarkers = ({ pins, pickedPoint, userPoint }) => {
          markers.clearLayers();
          pins.forEach((pin) => {
            const label = document.createElement('span');
            label.textContent = pin.name;
            const select = () => send({ type: 'select', id: pin.id });
            const marker = dot(pin.point, pin.color, true).bindTooltip(label).on('click', select);
            const path = marker.getElement();
            path.setAttribute('role', 'button');
            path.setAttribute('aria-label', pin.name);
            path.setAttribute('tabindex', '0');
            path.addEventListener('keydown', (event) => {
              if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); select(); }
            });
          });
          if (pickedPoint) dot(pickedPoint, '#593BFA');
          if (userPoint) {
            dot(userPoint, '#1576CE');
            if (userPoint.latitude !== previousUserPoint?.latitude || userPoint.longitude !== previousUserPoint?.longitude) {
              map.setView(latLng(userPoint), 14);
            }
          }
          previousUserPoint = userPoint;
        };
        map.on('click', ({ latlng }) => send({ type: 'pick', latitude: latlng.lat, longitude: latlng.lng }));
        send({ type: 'ready' });
      }
    </script></body></html>`;
}

export default function AndroidFallbackMap({ boundary, pins, pickedPoint, userPoint, onPick, onSelect }: LocationMapProps) {
  const map = useRef<WebView<unknown>>(null);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const source = useMemo(() => ({ html: mapHtml(boundary) }), [boundary]);

  useEffect(() => {
    if (!ready) return;
    const markers = JSON.stringify({ pins: pins ?? [], pickedPoint, userPoint });
    map.current?.injectJavaScript(`window.updateMarkers(${markers}); true;`);
  }, [pins, pickedPoint, ready, userPoint]);

  return (
    <View style={styles.map}>
      <WebView<unknown> ref={map} style={styles.map} source={source} originWhitelist={['*']} startInLoadingState
        applicationNameForUserAgent="TripToGo/1.0" allowFileAccess={false} setSupportMultipleWindows={false}
        onShouldStartLoadWithRequest={({ url }) => {
          if (url === attributionUrl) void Linking.openURL(url).catch(() => {});
          return url === 'about:blank' || url.startsWith('data:text/html');
        }}
        onLoadStart={() => setReady(false)} onError={() => setFailed(true)}
        onMessage={({ nativeEvent }) => {
          let message;
          try {
            message = JSON.parse(nativeEvent.data);
          } catch {
            return;
          }
          if (!message) return;
          if (message.type === 'ready') setReady(true);
          if (message.type === 'error') setFailed(true);
          if (message.type === 'select' && pins?.some((pin) => pin.id === message.id)) onSelect?.(message.id);
          if (message.type === 'pick' && Number.isFinite(message.latitude) && Number.isFinite(message.longitude)) {
            onPick?.({ latitude: message.latitude, longitude: message.longitude });
          }
        }} />
      {failed && (
        <Pressable accessibilityRole="button" style={styles.retry} onPress={() => { setFailed(false); map.current?.reload(); }}>
          <Text>Could not load the map. Try again.</Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  map: { flex: 1, backgroundColor: '#EEEAF8' },
  retry: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center', backgroundColor: '#EEEAF8' },
});
