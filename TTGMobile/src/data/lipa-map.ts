import { useEffect, useState } from 'react';

import { request } from './api';
import type { MapPoint } from './places';

type Position = [longitude: number, latitude: number];
type BoundaryFeature = {
  geometry: { type: 'Polygon'; coordinates: Position[][] } | { type: 'MultiPolygon'; coordinates: Position[][][] };
};

export type CityBoundary = {
  polygons: MapPoint[][][];
  northEast: MapPoint;
  southWest: MapPoint;
  outsideMask: MapPoint[][];
};

export type MapPin = { id: string; name: string; color: string; point: MapPoint };

export type LocationMapProps = {
  boundary: CityBoundary;
  pins?: MapPin[];
  pickedPoint?: MapPoint;
  userPoint?: MapPoint;
  onPick?: (point: MapPoint) => void;
  onSelect?: (id: string) => void;
};

async function getBoundary(signal: AbortSignal): Promise<CityBoundary> {
  const { geometry } = await request<BoundaryFeature>('/locations/boundary', 'Could not load the Lipa boundary.', { signal });
  const polygons = (geometry.type === 'Polygon' ? [geometry.coordinates] : geometry.coordinates)
    .map((polygon) => polygon.map((ring) => ring.map(([longitude, latitude]) => ({ latitude, longitude }))));
  const points = polygons.flat(2);
  const latitude = points.map((point) => point.latitude);
  const longitude = points.map((point) => point.longitude);
  const northEast = { latitude: Math.max(...latitude), longitude: Math.max(...longitude) };
  const southWest = { latitude: Math.min(...latitude), longitude: Math.min(...longitude) };
  const padding = 2;
  const west = southWest.longitude - padding;
  const east = northEast.longitude + padding;
  const south = southWest.latitude - padding;
  const north = northEast.latitude + padding;
  return {
    polygons,
    northEast,
    southWest,
    outsideMask: [[
      { latitude: south, longitude: west }, { latitude: north, longitude: west },
      { latitude: north, longitude: east }, { latitude: south, longitude: east },
    ], ...polygons.map(([outline]) => outline)],
  };
}

export function useLipaBoundary() {
  const [state, setState] = useState<{ boundary?: CityBoundary; failed?: boolean }>({});
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    getBoundary(controller.signal).then((boundary) => {
      if (!controller.signal.aborted) setState({ boundary });
    }).catch(() => {
      if (!controller.signal.aborted) setState({ failed: true });
    });
    return () => controller.abort();
  }, [attempt]);

  return { ...state, retry: () => { setState({}); setAttempt((value) => value + 1); } };
}

// An edge counts as inside, matching the backend's polygon covers check.
function ringPosition(point: MapPoint, ring: MapPoint[]) {
  let inside = false;
  const { longitude: x, latitude: y } = point;
  for (let index = 1; index < ring.length; index++) {
    const { longitude: ax, latitude: ay } = ring[index - 1];
    const { longitude: bx, latitude: by } = ring[index];
    if (ax === bx && ay === by) continue;
    const cross = (x - ax) * (by - ay) - (y - ay) * (bx - ax);
    if (Math.abs(cross) < 1e-12 && x >= Math.min(ax, bx) && x <= Math.max(ax, bx)
      && y >= Math.min(ay, by) && y <= Math.max(ay, by)) return 'edge';
    if ((ay > y) !== (by > y) && x < ax + (bx - ax) * (y - ay) / (by - ay)) inside = !inside;
  }
  return inside ? 'inside' : 'outside';
}

export function insideLipa(boundary: CityBoundary, point: MapPoint) {
  return boundary.polygons.some(([shell, ...holes]) =>
    ringPosition(point, shell) !== 'outside' && holes.every((hole) => ringPosition(point, hole) !== 'inside'));
}
