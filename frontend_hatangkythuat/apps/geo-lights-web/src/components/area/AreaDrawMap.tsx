'use client';
import React, { useRef, useEffect, useCallback, useState } from 'react';
import { MapContainer, TileLayer, FeatureGroup, useMap } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import 'leaflet-draw/dist/leaflet.draw.css';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import Chip from '@mui/material/Chip';
import Button from '@mui/material/Button';
import TextField from '@mui/material/TextField';

if (typeof window !== 'undefined') {
  (window as any).L = L;
}
import 'leaflet-draw';

// Fix default marker icon
delete (L.Icon.Default.prototype as any)._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon-2x.png',
  iconUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-icon.png',
  shadowUrl: 'https://cdnjs.cloudflare.com/ajax/libs/leaflet/1.9.4/images/marker-shadow.png',
});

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
  const [showJsonInput, setShowJsonInput] = useState(false);
  const [jsonInputValue, setJsonInputValue] = useState('');
  // fitBoundsGeoJson drives FitBounds — updated on JSON import
  const [fitBoundsGeoJson, setFitBoundsGeoJson] = useState<GeoJSON.FeatureCollection | null>(null);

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

  const handleJsonImport = useCallback(() => {
    if (!jsonInputValue || !featureGroupRef.current) return;
    try {
      let parsed = JSON.parse(jsonInputValue);
      // Handle all GeoJSON types
      if (parsed.type === 'Polygon' || parsed.type === 'MultiPolygon') {
        parsed = { type: 'Feature', properties: {}, geometry: parsed };
      }
      if (parsed.type === 'Feature') {
        parsed = { type: 'FeatureCollection', features: [parsed] };
      }
      if (parsed.type !== 'FeatureCollection' || !parsed.features?.length) {
        alert('GeoJSON không hợp lệ. Vui lòng kiểm tra lại.');
        return;
      }
      const fg = featureGroupRef.current;
      fg.clearLayers();
      L.geoJSON(parsed).eachLayer(layer => fg.addLayer(layer));
      // Calculate area and notify
      let totalArea = 0;
      fg.eachLayer((layer: any) => {
        if (layer instanceof L.Polygon) {
          const latlngs = layer.getLatLngs()[0] as L.LatLng[];
          if ((L as any).GeometryUtil) {
            totalArea += (L as any).GeometryUtil.geodesicArea(latlngs);
          }
        }
      });
      const geoData = fg.toGeoJSON() as GeoJSON.FeatureCollection;
      setAreaM2(Math.round(totalArea));
      onChange(JSON.stringify(geoData), Math.round(totalArea));
      // Trigger FitBounds via state update
      setFitBoundsGeoJson(parsed);
      setShowJsonInput(false);
      setJsonInputValue('');
    } catch (e) {
      alert('Lỗi khi phân tích JSON: ' + (e as Error).message);
    }
  }, [jsonInputValue, featureGroupRef, onChange]);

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
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
            url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          />
          <FitBounds geojson={fitBoundsGeoJson ?? parsedInitial} />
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
      </Box>
      <Box display="flex" alignItems="center" gap={1} mt={1} flexWrap="wrap">
        {!readOnly && (
          <Typography variant="caption" color="text.secondary">
            Dùng công cụ <b>Polygon</b> (góc trên phải bản đồ) để vẽ ranh giới khu vực. Nhấn đúp để kết thúc vẽ.
          </Typography>
        )}
        {!readOnly && (
          <Button size="small" variant="outlined" onClick={() => setShowJsonInput(p => !p)}>
            Nhập từ JSON
          </Button>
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
      {!readOnly && showJsonInput && (
        <Box sx={{ width: '100%', mt: 1 }}>
          <TextField
            multiline
            rows={5}
            fullWidth
            size="small"
            label="Dán GeoJSON vào đây"
            placeholder='{"type":"FeatureCollection","features":[...]}'
            value={jsonInputValue}
            onChange={e => setJsonInputValue(e.target.value)}
          />
          <Box mt={1} display="flex" gap={1}>
            <Button size="small" variant="contained" onClick={handleJsonImport}>Áp dụng</Button>
            <Button size="small" onClick={() => { setShowJsonInput(false); setJsonInputValue(''); }}>Hủy</Button>
          </Box>
        </Box>
      )}
    </Box>
  );
}
