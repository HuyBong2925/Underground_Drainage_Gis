export type BoundaryGeometry = GeoJSON.Polygon | GeoJSON.MultiPolygon;

const EARTH_RADIUS_M = 6371008.8;

export function parseBoundaryGeometry(value?: string | object | null): BoundaryGeometry | null {
  if (!value) return null;
  try {
    const parsed = typeof value === 'string' ? JSON.parse(value) : value;
    if (parsed?.type === 'FeatureCollection') {
      return parsed.features?.[0]?.geometry ?? null;
    }
    if (parsed?.type === 'Feature') return parsed.geometry ?? null;
    if (parsed?.type === 'Polygon' || parsed?.type === 'MultiPolygon') return parsed;
  } catch {
    return null;
  }
  return null;
}

export function geometryToFeatureCollection(geometry?: string | BoundaryGeometry | null): GeoJSON.FeatureCollection | null {
  const parsed = typeof geometry === 'string' ? parseBoundaryGeometry(geometry) : geometry;
  if (!parsed) return null;
  return {
    type: 'FeatureCollection',
    features: [{ type: 'Feature', properties: {}, geometry: parsed }],
  };
}

export function featureCollectionToGeometry(featureCollection: GeoJSON.FeatureCollection): BoundaryGeometry | null {
  const geometry = featureCollection.features?.[0]?.geometry;
  return geometry?.type === 'Polygon' || geometry?.type === 'MultiPolygon' ? geometry : null;
}

function collectCoordinates(geometry: BoundaryGeometry): GeoJSON.Position[] {
  if (geometry.type === 'Polygon') {
    return geometry.coordinates.flat() as GeoJSON.Position[];
  }
  return geometry.coordinates.flat(2) as GeoJSON.Position[];
}

export function calculateBoundaryMetrics(geometry: BoundaryGeometry, areaM2?: number) {
  const coords = collectCoordinates(geometry);
  const lngs = coords.map(([lng]) => lng);
  const lats = coords.map(([, lat]) => lat);
  const bbox: [number, number, number, number] = [
    Math.min(...lngs),
    Math.min(...lats),
    Math.max(...lngs),
    Math.max(...lats),
  ];

  const centroid_lng = lngs.reduce((sum, value) => sum + value, 0) / lngs.length;
  const centroid_lat = lats.reduce((sum, value) => sum + value, 0) / lats.length;

  return {
    geometry_type: geometry.type,
    centroid_lat,
    centroid_lng,
    bbox: JSON.stringify(bbox),
    boundary_area_ha: areaM2 ? areaM2 / 10000 : undefined,
    boundary_length_m: calculateBoundaryLengthM(geometry),
  };
}

function haversineDistanceM(a: GeoJSON.Position, b: GeoJSON.Position): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b[1] - a[1]);
  const dLng = toRad(b[0] - a[0]);
  const lat1 = toRad(a[1]);
  const lat2 = toRad(b[1]);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.sqrt(h));
}

function ringLengthM(ring: GeoJSON.Position[]): number {
  return ring.reduce((sum, point, index) => {
    if (index === 0) return sum;
    return sum + haversineDistanceM(ring[index - 1], point);
  }, 0);
}

export function calculateBoundaryLengthM(geometry: BoundaryGeometry): number {
  if (geometry.type === 'Polygon') {
    return ringLengthM(geometry.coordinates[0] as GeoJSON.Position[]);
  }
  return geometry.coordinates.reduce(
    (sum, polygon) => sum + ringLengthM(polygon[0] as GeoJSON.Position[]),
    0
  );
}

export function buildBoundaryPayload(values: Record<string, any>, areaM2?: number): Record<string, any> {
  const geometry = parseBoundaryGeometry(values.boundary_geojson);
  if (!geometry) return values;
  return {
    ...values,
    boundary_geojson: JSON.stringify(geometry),
    ...calculateBoundaryMetrics(geometry, areaM2),
  };
}

export function isPointInPolygon(point: [number, number], vs: [number, number][]): boolean {
  const [x, y] = point;
  let inside = false;
  for (let i = 0, j = vs.length - 1; i < vs.length; j = i++) {
    const [xi, yi] = vs[i];
    const [xj, yj] = vs[j];
    const intersect = yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

export function isPointInGeoJson(point: [number, number], geojson?: string | object | null): boolean {
  if (!geojson) return true;
  try {
    const geom = typeof geojson === 'string' ? JSON.parse(geojson) : geojson;
    if (!geom || !geom.type) return true;

    if (geom.type === 'Polygon') {
      const ring = geom.coordinates?.[0];
      if (!Array.isArray(ring) || ring.length === 0) return true;
      return isPointInPolygon(point, ring);
    }

    if (geom.type === 'MultiPolygon') {
      const polys = geom.coordinates;
      if (!Array.isArray(polys)) return true;
      return polys.some((poly: any) => {
        const ring = poly?.[0];
        return Array.isArray(ring) && isPointInPolygon(point, ring);
      });
    }
  } catch (e) {
    console.error('Failed to parse geojson for point in polygon validation:', e);
  }
  return true;
}

export function isGeometryInBoundary(
  geometry: { type: string; coordinates: any },
  boundaryGeoJson?: string | object | null
): boolean {
  if (!boundaryGeoJson) return true;

  const pointsToCheck: [number, number][] = [];
  if (geometry.type === 'Point') {
    pointsToCheck.push(geometry.coordinates);
  } else if (geometry.type === 'LineString') {
    if (Array.isArray(geometry.coordinates)) {
      geometry.coordinates.forEach((c: any) => pointsToCheck.push(c));
    }
  } else if (geometry.type === 'Polygon') {
    const ring = geometry.coordinates?.[0] || [];
    if (Array.isArray(ring)) {
      ring.forEach((c: any) => pointsToCheck.push(c));
    }
  }

  if (pointsToCheck.length === 0) return true;
  return pointsToCheck.every((pt) => isPointInGeoJson(pt, boundaryGeoJson));
}
