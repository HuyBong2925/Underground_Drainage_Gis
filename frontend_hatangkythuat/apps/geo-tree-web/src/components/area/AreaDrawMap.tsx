'use client';
import React, { useRef, useEffect, useCallback, useState } from 'react';
import { MapContainer, TileLayer, FeatureGroup, useMap } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import 'leaflet-draw/dist/leaflet.draw.css';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import Chip from '@mui/material/Chip';

if (typeof window !== 'undefined') {
  (window as any).L = L;
}
import 'leaflet-draw';

// --- Tile layer definitions ---
type MapLayer = 'google_road' | 'google_satellite' | 'google_hybrid' | 'osm';

interface LayerConfig {
  url: string;
  attribution: string;
  label: string;
  subLabel: string;
  thumb: string; // thumbnail image URL
  subdomains: string[];
}

const MAP_LAYERS: Record<MapLayer, LayerConfig> = {
  google_road: {
    url: 'https://mt{s}.google.com/vt/lyrs=m&x={x}&y={y}&z={z}',
    attribution: '&copy; <a href="https://maps.google.com">Google Maps</a>',
    label: 'Bản đồ',
    subLabel: 'Google Map',
    thumb: 'https://mt0.google.com/vt/lyrs=m&x=856&y=548&z=10',
    subdomains: ['0', '1', '2', '3'],
  },
  google_satellite: {
    url: 'https://mt{s}.google.com/vt/lyrs=s&x={x}&y={y}&z={z}',
    attribution: '&copy; <a href="https://maps.google.com">Google Satellite</a>',
    label: 'Vệ tinh',
    subLabel: 'Google Satellite',
    thumb: 'https://mt0.google.com/vt/lyrs=s&x=856&y=548&z=10',
    subdomains: ['0', '1', '2', '3'],
  },
  google_hybrid: {
    url: 'https://mt{s}.google.com/vt/lyrs=y&x={x}&y={y}&z={z}',
    attribution: '&copy; <a href="https://maps.google.com">Google Hybrid</a>',
    label: 'Hybrid',
    subLabel: 'Google Hybrid',
    thumb: 'https://mt0.google.com/vt/lyrs=y&x=856&y=548&z=10',
    subdomains: ['0', '1', '2', '3'],
  },
  osm: {
    url: 'https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    label: 'OpenStreet',
    subLabel: 'OpenStreetMap',
    thumb: 'https://a.tile.openstreetmap.org/10/856/548.png',
    subdomains: ['a', 'b', 'c'],
  },
};

// Fix default marker icon
delete (L.Icon.Default.prototype as any)._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon-2x.png',
  iconUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon.png',
  shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-shadow.png',
});

// --- Layer switcher: Google-Maps-style panel ---
function LayerSwitcherControl({ activeLayer, onChangeLayer }: { activeLayer: MapLayer; onChangeLayer: (l: MapLayer) => void }) {
  const [open, setOpen] = useState(false);

  return (
    <Box
      sx={{ position: 'absolute', bottom: 30, right: 10, zIndex: 1000 }}
      onMouseLeave={() => setOpen(false)}
    >
      {/* Dropdown panel */}
      {open && (
        <Box
          sx={{
            position: 'absolute',
            bottom: 44,
            right: 0,
            display: 'flex',
            gap: 1,
            bgcolor: 'white',
            borderRadius: 2,
            boxShadow: '0 2px 12px rgba(0,0,0,0.22)',
            p: 1.5,
            mb: 0.5,
          }}
        >
          {(Object.entries(MAP_LAYERS) as [MapLayer, LayerConfig][]).map(([key, cfg]) => {
            const isActive = activeLayer === key;
            return (
              <Box
                key={key}
                onClick={() => { onChangeLayer(key); setOpen(false); }}
                sx={{
                  cursor: 'pointer',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: 0.5,
                  width: 70,
                }}
              >
                <Box
                  sx={{
                    width: 64,
                    height: 52,
                    borderRadius: 1.5,
                    overflow: 'hidden',
                    border: isActive ? '2.5px solid #1976d2' : '2px solid transparent',
                    boxShadow: isActive ? '0 0 0 1px #1976d2' : '0 1px 4px rgba(0,0,0,0.18)',
                    transition: 'border 0.15s',
                    '&:hover': { border: '2.5px solid #1976d2' },
                  }}
                >
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={cfg.thumb}
                    alt={cfg.label}
                    width={64}
                    height={52}
                    style={{ display: 'block', objectFit: 'cover', width: '100%', height: '100%' }}
                    onError={e => { (e.target as HTMLImageElement).style.display = 'none'; }}
                  />
                </Box>
                <Typography
                  variant="caption"
                  sx={{
                    fontSize: 10.5,
                    fontWeight: isActive ? 700 : 400,
                    color: isActive ? 'primary.main' : 'text.primary',
                    textAlign: 'center',
                    lineHeight: 1.2,
                  }}
                >
                  {cfg.label}
                </Typography>
              </Box>
            );
          })}
        </Box>
      )}

      {/* Toggle button */}
      <Box
        onClick={() => setOpen(v => !v)}
        onMouseEnter={() => setOpen(true)}
        sx={{
          width: 40,
          height: 40,
          borderRadius: 1,
          bgcolor: 'white',
          boxShadow: '0 1px 6px rgba(0,0,0,0.2)',
          cursor: 'pointer',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 0,
          border: '1px solid rgba(0,0,0,0.08)',
          overflow: 'hidden',
          transition: 'box-shadow 0.15s',
          '&:hover': { boxShadow: '0 2px 10px rgba(0,0,0,0.28)' },
        }}
      >
        <Box sx={{ width: '100%', height: '100%', overflow: 'hidden' }}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={MAP_LAYERS[activeLayer].thumb}
            alt={MAP_LAYERS[activeLayer].label}
            width={40}
            height={40}
            style={{ display: 'block', objectFit: 'cover', width: '100%', height: '100%' }}
            onError={e => { (e.target as HTMLImageElement).style.background = '#eee'; }}
          />
        </Box>
      </Box>
    </Box>
  );
}

interface DrawControlProps {
  featureGroupRef: React.RefObject<L.FeatureGroup>;
  onGeometryChange: (geojson: GeoJSON.FeatureCollection, areaM2: number) => void;
  polygonOnly?: boolean;
}

function DrawControl({ featureGroupRef, onGeometryChange, polygonOnly = true }: DrawControlProps) {
  const map = useMap();
  const drawControlRef = useRef<any>(null);

  useEffect(() => {
    const fg = featureGroupRef.current;
    if (!fg || !map) return;

    if (drawControlRef.current) {
      map.removeControl(drawControlRef.current);
    }

    const drawControl = new (L.Control as any).Draw({
      position: 'topright',
      draw: {
        polygon: {
          allowIntersection: false,
          showArea: true,
          shapeOptions: { color: '#2e7d32', weight: 2, fillOpacity: 0.25, fillColor: '#4caf50' },
        },
        polyline: !polygonOnly ? { shapeOptions: { color: '#1976d2', weight: 3 } } : false,
        rectangle: !polygonOnly ? { shapeOptions: { color: '#f9a825', weight: 2, fillOpacity: 0.2 } } : false,
        circle: false,
        circlemarker: false,
        marker: false,
      },
      edit: {
        featureGroup: fg,
        remove: true,
      },
    });

    drawControlRef.current = drawControl;
    map.addControl(drawControl);

    const extractAndNotify = () => {
      if (!fg) return;
      const data = fg.toGeoJSON() as GeoJSON.FeatureCollection;
      let totalArea = 0;
      fg.eachLayer((layer: any) => {
        if (layer instanceof L.Polygon) {
          const latlngs = layer.getLatLngs()[0] as L.LatLng[];
          if ((L as any).GeometryUtil) {
            totalArea += (L as any).GeometryUtil.geodesicArea(latlngs);
          } else if (latlngs.length >= 3) {
            let a = 0;
            for (let i = 0; i < latlngs.length; i++) {
              const j = (i + 1) % latlngs.length;
              a += latlngs[i].lng * latlngs[j].lat - latlngs[j].lng * latlngs[i].lat;
            }
            totalArea += Math.abs(a / 2) * 111320 * 111320 * Math.cos(latlngs[0].lat * Math.PI / 180);
          }
        }
      });
      onGeometryChange(data, Math.round(totalArea));
    };

    map.on(L.Draw.Event.CREATED, (e: any) => { fg.addLayer(e.layer); extractAndNotify(); });
    map.on(L.Draw.Event.EDITED, extractAndNotify);
    map.on(L.Draw.Event.DELETED, extractAndNotify);

    return () => {
      try { map.removeControl(drawControlRef.current); } catch { }
      map.off(L.Draw.Event.CREATED);
      map.off(L.Draw.Event.EDITED);
      map.off(L.Draw.Event.DELETED);
    };
  }, [featureGroupRef, onGeometryChange, map, polygonOnly]);

  return null;
}

function FitBounds({ geojson }: { geojson?: GeoJSON.FeatureCollection | null }) {
  const map = useMap();
  useEffect(() => {
    if (!geojson?.features?.length) return;
    try {
      const layer = L.geoJSON(geojson);
      const bounds = layer.getBounds();
      if (bounds.isValid()) map.fitBounds(bounds, { padding: [50, 50] });
    } catch { }
  }, [geojson, map]);
  return null;
}

export interface AreaDrawMapProps {
  /** GeoJSON string hiện tại (khi edit) */
  initialGeoJson?: string;
  /** Callback khi người dùng vẽ/sửa: trả về GeoJSON string + diện tích m² */
  onChange: (geoJsonStr: string, areaM2: number) => void;
  height?: string;
  readOnly?: boolean;
}

export default function AreaDrawMap({ initialGeoJson, onChange, height = '400px', readOnly = false }: AreaDrawMapProps) {
  const featureGroupRef = useRef<L.FeatureGroup>(null);
  const [areaM2, setAreaM2] = useState<number>(0);
  const [activeLayer, setActiveLayer] = useState<MapLayer>('google_road');

  // Parse initial geojson
  const parsedInitial: GeoJSON.FeatureCollection | null = (() => {
    if (!initialGeoJson) return null;
    try { return JSON.parse(initialGeoJson); } catch { return null; }
  })();

  const onFeatureGroupReady = useCallback((ref: L.FeatureGroup | null) => {
    if (!ref) return;
    (featureGroupRef as any).current = ref;
    if (parsedInitial?.features?.length) {
      ref.clearLayers();
      L.geoJSON(parsedInitial).eachLayer(layer => ref.addLayer(layer));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialGeoJson]);

  const handleChange = useCallback((geojson: GeoJSON.FeatureCollection, m2: number) => {
    setAreaM2(m2);
    onChange(JSON.stringify(geojson), m2);
  }, [onChange]);

  return (
    <Box>
      <Box
        sx={{
          height,
          width: '100%',
          borderRadius: 2,
          overflow: 'hidden',
          border: '1px solid',
          borderColor: 'divider',
          position: 'relative',
        }}
      >
        <MapContainer
          center={[
            parseFloat(process.env.NEXT_PUBLIC_MAP_CENTER_LAT || '16.0544'),
            parseFloat(process.env.NEXT_PUBLIC_MAP_CENTER_LNG || '108.2022'),
          ]}
          zoom={13}
          style={{ height: '100%', width: '100%' }}
          scrollWheelZoom
        >
          <TileLayer
            key={activeLayer}
            attribution={MAP_LAYERS[activeLayer].attribution}
            url={MAP_LAYERS[activeLayer].url}
            subdomains={MAP_LAYERS[activeLayer].subdomains}
            maxZoom={20}
          />
          <FitBounds geojson={parsedInitial} />
          <FeatureGroup ref={onFeatureGroupReady}>
            {!readOnly && (
              <DrawControl
                featureGroupRef={featureGroupRef}
                onGeometryChange={handleChange}
                polygonOnly
              />
            )}
          </FeatureGroup>
        </MapContainer>
        {/* Layer switcher - absolute inside the map box */}
        <LayerSwitcherControl activeLayer={activeLayer} onChangeLayer={setActiveLayer} />
      </Box>
      <Box display="flex" alignItems="center" gap={1} mt={1} flexWrap="wrap">
        {!readOnly && (
          <Typography variant="caption" color="text.secondary">
            Dùng công cụ <b>Polygon</b> (góc trên phải bản đồ) để vẽ ranh giới khu vực. Nhấn đúp để kết thúc vẽ.
          </Typography>
        )}
        {areaM2 > 0 && (
          <Chip
            size="small"
            label={`Diện tích: ${areaM2 >= 10000 ? (areaM2 / 10000).toFixed(2) + ' ha' : areaM2.toLocaleString('vi-VN') + ' m²'}`}
            color="success"
            variant="outlined"
          />
        )}
        {parsedInitial?.features?.length && areaM2 === 0 && (
          <Chip size="small" label="Đã có ranh giới" color="info" variant="outlined" />
        )}
      </Box>
    </Box>
  );
}
