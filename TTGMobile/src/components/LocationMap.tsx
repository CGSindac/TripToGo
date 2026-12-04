import Constants from 'expo-constants';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import MapView, { Marker, Polygon } from 'react-native-maps';

import type { LocationMapProps } from '../data/lipa-map';

const mapStyle = [{ featureType: 'poi', stylers: [{ visibility: 'off' }] }];

export default function LocationMap(props: LocationMapProps) {
  if (Platform.OS === 'android' && !Constants.expoVersion
    && Constants.expoConfig?.extra?.androidGoogleMapsConfigured !== true) {
    return (
      <View style={[styles.container, styles.unavailable]}>
        <Text accessibilityRole="alert" style={styles.unavailableText}>
          Maps are unavailable in this Android build.
        </Text>
      </View>
    );
  }

  return <NativeLocationMap {...props} />;
}

function NativeLocationMap({ boundary, pins, pickedPoint, userPoint, onPick, onSelect }: LocationMapProps) {
  const map = useRef<MapView>(null);
  const fittedMap = useRef<number | undefined>(undefined);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [attempt, setAttempt] = useState(0);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [pickError, setPickError] = useState(false);
  const useCrosshair = Platform.OS === 'android' && Boolean(onPick);
  const { northEast, southWest } = boundary;
  const region = useMemo(() => ({
    latitude: (northEast.latitude + southWest.latitude) / 2,
    longitude: (northEast.longitude + southWest.longitude) / 2,
    latitudeDelta: (northEast.latitude - southWest.latitude) * 1.15,
    longitudeDelta: (northEast.longitude - southWest.longitude) * 1.15,
  }), [northEast, southWest]);

  useEffect(() => {
    if (status !== 'ready' || size.width <= 48 || size.height <= 48 || fittedMap.current === attempt) return;
    fittedMap.current = attempt;
    if (Platform.OS === 'android') {
      // Google Maps zoom uses a 256-point world at zoom zero.
      const latitudeScale = Math.cos(region.latitude * Math.PI / 180);
      const horizontalZoom = (size.width - 48) * 360 / (256 * region.longitudeDelta);
      const verticalZoom = (size.height - 48) * 360 * latitudeScale / (256 * region.latitudeDelta);
      map.current?.setCamera({
        center: { latitude: region.latitude, longitude: region.longitude },
        zoom: Math.log2(Math.min(horizontalZoom, verticalZoom)),
      });
      map.current?.setMapBoundaries(northEast, southWest);
    } else {
      map.current?.fitToCoordinates([southWest, northEast], {
        edgePadding: { top: 24, right: 24, bottom: 24, left: 24 }, animated: false,
      });
    }
  }, [status, size.width, size.height, region, northEast, southWest, attempt]);

  useEffect(() => {
    if (status !== 'loading') return;
    const timer = setTimeout(() => setStatus('error'), 12000);
    return () => clearTimeout(timer);
  }, [attempt, status]);

  useEffect(() => {
    if (status === 'ready' && userPoint) {
      if (Platform.OS === 'android') {
        map.current?.animateCamera({ center: userPoint, zoom: 14 }, { duration: 350 });
      } else {
        map.current?.animateToRegion({ ...userPoint, latitudeDelta: 0.025, longitudeDelta: 0.025 }, 350);
      }
    }
  }, [status, userPoint]);

  const pickMapCenter = async () => {
    if (!map.current || !onPick) return;
    try {
      const { center } = await map.current.getCamera();
      onPick(center);
      setPickError(false);
    } catch {
      setPickError(true);
    }
  };

  return (
    <View style={styles.container}>
      <MapView key={attempt} ref={map} style={StyleSheet.absoluteFill} initialRegion={region}
        minZoomLevel={9} rotateEnabled={false} pitchEnabled={false} toolbarEnabled={false}
        showsPointsOfInterests={false} customMapStyle={Platform.OS === 'android' ? mapStyle : undefined}
        onLayout={({ nativeEvent: { layout: { width, height } } }) => setSize({ width, height })}
        onMapReady={() => setStatus('ready')}
        onPress={onPick && !useCrosshair ? (event) => onPick(event.nativeEvent.coordinate) : undefined}>
        <Polygon coordinates={boundary.outsideMask[0]} holes={boundary.outsideMask.slice(1)}
          strokeWidth={0} fillColor="rgba(255,255,255,0.65)" />
        {boundary.polygons.map(([outline, ...holes], index) => (
          <Polygon key={index} coordinates={outline} holes={holes} strokeWidth={2}
            strokeColor="#593BFA" fillColor="rgba(89,59,250,0.10)" />
        ))}
        {pins?.map((pin) => (
          <Marker key={pin.id} coordinate={pin.point} pinColor={pin.color} accessibilityLabel={pin.name}
            onPress={() => onSelect?.(pin.id)} />
        ))}
        {pickedPoint && <Marker coordinate={pickedPoint} title="Selected place" pinColor="#593BFA" />}
        {userPoint && <Marker coordinate={userPoint} title="Your location" pinColor="#1576CE" />}
      </MapView>
      {status === 'ready' && useCrosshair && (
        <>
          <View pointerEvents="none" style={styles.target}>
            <View style={styles.targetDot} />
          </View>
          <View pointerEvents="box-none" style={styles.centerAction}>
            {pickError && <Text accessibilityRole="alert" style={styles.centerError}>Could not select this point.</Text>}
            <Pressable accessibilityRole="button" style={styles.centerButton} onPress={pickMapCenter}>
              <Text style={styles.retry}>Drop pin here</Text>
            </Pressable>
          </View>
        </>
      )}
      {status !== 'ready' && (
        <View style={styles.overlay}>
          {status === 'loading' ? <ActivityIndicator color="#593BFA" accessibilityLabel="Loading map" /> : (
            <Pressable accessibilityRole="button" onPress={() => { setStatus('loading'); setAttempt((value) => value + 1); }}>
              <Text style={styles.retry}>Could not open the map. Try again.</Text>
            </Pressable>
          )}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#EEEAF8' },
  unavailable: { justifyContent: 'center', alignItems: 'center', padding: 16 },
  unavailableText: { color: '#17133D', textAlign: 'center' },
  target: { ...StyleSheet.absoluteFill, justifyContent: 'center', alignItems: 'center' },
  targetDot: { width: 16, height: 16, borderRadius: 8, borderWidth: 3, borderColor: '#593BFA', backgroundColor: 'rgba(255,255,255,0.55)' },
  centerAction: { position: 'absolute', left: 0, right: 0, bottom: 10, alignItems: 'center', gap: 4 },
  centerButton: { borderRadius: 20, backgroundColor: '#FFFFFF', paddingVertical: 9, paddingHorizontal: 14, elevation: 3 },
  centerError: { backgroundColor: '#FFFFFF', borderRadius: 4, color: '#A2254E', paddingHorizontal: 6 },
  overlay: { ...StyleSheet.absoluteFill, justifyContent: 'center', alignItems: 'center', backgroundColor: '#F8F6FF' },
  retry: { color: '#593BFA', fontWeight: '700' },
});
