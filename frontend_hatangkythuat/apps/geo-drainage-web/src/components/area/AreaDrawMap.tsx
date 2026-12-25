'use client';
import React, { useRef, useEffect, useCallback, useState } from 'react';
import { MapContainer, TileLayer, FeatureGroup, useMap } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import 'leaflet-draw/dist/leaflet.draw.css';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import Chip from '@mui/material/Chip';
import IconButton from '@mui/material/IconButton';
import Tooltip from '@mui/material/Tooltip';
import { toast } from 'react-toastify';
import { geometryToFeatureCollection, isGeometryInBoundary, featureCollectionToGeometry } from '@/utils/boundaryGeojson';
import { useSystemSettings } from '@/lib/hooks/useSystemSettings';
import { useFullscreenBox } from '@/lib/hooks/useFullscreenBox';
import SovereigntyIslandLabels from '@/components/maps/SovereigntyIslandLabels';
import { GOOGLE_MAPS_STREET_TILE } from '@/config/basemaps';
import { fixLeafletDefaultIcon } from '@/components/maps/leafletSetup';

if (typeof window !== 'undefined') {
  (window as any).L = L;
}
import 'leaflet-draw';

fixLeafletDefaultIcon();

interface DrawControlProps {
  featureGroupRef: React.RefObject<L.FeatureGroup>;
  onGeometryChange: (geojson: GeoJSON.FeatureCollection, areaM2: number) => void;
  polygonOnly?: boolean;
  parentGeoJson?: string | null;
  parsedInitial?: GeoJSON.FeatureCollection | null;
}

function DrawControl({
  featureGroupRef,
  onGeometryChange,
  polygonOnly = true,
  parentGeoJson,
  parsedInitial
}: DrawControlProps) {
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

    const extractAndNotify = (layerToRemove?: any, isCreated = false) => {
      if (!fg) return;
      const data = fg.toGeoJSON() as GeoJSON.FeatureCollection;

      // Validate containment in parentGeoJson
      if (parentGeoJson) {
        try {
          const parsedParent = typeof parentGeoJson === 'string' ? JSON.parse(parentGeoJson) : parentGeoJson;
          const geom = featureCollectionToGeometry(data);
          if (geom && !isGeometryInBoundary(geom as any, parsedParent)) {
            toast.error("Ranh giới vẽ phải nằm hoàn toàn bên trong ranh giới của cấp trên!");
            
            if (isCreated && layerToRemove) {
              fg.removeLayer(layerToRemove);
            } else {
              fg.clearLayers();
              if (parsedInitial?.features?.length) {
                L.geoJSON(parsedInitial).eachLayer(layer => fg.addLayer(layer));
              }
            }
            const revertedData = fg.toGeoJSON() as GeoJSON.FeatureCollection;
            onGeometryChange(revertedData, 0);
            return;
          }
        } catch (e) {
          console.error("Failed validation check:", e);
        }
      }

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

    map.on(L.Draw.Event.CREATED, (e: any) => { fg.addLayer(e.layer); extractAndNotify(e.layer, true); });
    map.on(L.Draw.Event.EDITED, () => extractAndNotify());
    map.on(L.Draw.Event.DELETED, () => extractAndNotify());

    return () => {
      try { map.removeControl(drawControlRef.current); } catch { }
      map.off(L.Draw.Event.CREATED);
      map.off(L.Draw.Event.EDITED);
      map.off(L.Draw.Event.DELETED);
    };
  }, [featureGroupRef, onGeometryChange, map, polygonOnly, parentGeoJson, parsedInitial]);

  return null;
}

function InvalidateOnResize({ trigger }: { trigger: unknown }) {
  const map = useMap();
  useEffect(() => {
    // Leaflet không tự nhận biết container đổi kích thước (vd: bật/tắt fullscreen),
    // phải gọi invalidateSize sau khi layout đã áp dụng kích thước mới.
    const id = setTimeout(() => map.invalidateSize(), 0);
    return () => clearTimeout(id);
  }, [trigger, map]);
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
function CenterMapOnSettings({ defaultLat, defaultLng, hasInitialFeatures }: { defaultLat?: number; defaultLng?: number; hasInitialFeatures: boolean }) {
  const map = useMap();
  useEffect(() => {
    if (!hasInitialFeatures && defaultLat && defaultLng) {
      map.setView([defaultLat, defaultLng], 13);
    }
  }, [defaultLat, defaultLng, hasInitialFeatures, map]);
  return null;
}

interface StaticLayersProps {
  parentGeoJson?: string | null;
  peerGeometries?: Array<{ id: string; name: string; geo_json: string; color?: string }>;
}

function StaticLayers({ parentGeoJson, peerGeometries }: StaticLayersProps) {
  const map = useMap();
  const layersRef = useRef<L.Layer[]>([]);

  useEffect(() => {
    // Remove old layers
    layersRef.current.forEach(layer => map.removeLayer(layer));
    layersRef.current = [];

    // Render parent boundary
    if (parentGeoJson) {
      try {
        const parsed = typeof parentGeoJson === 'string' ? JSON.parse(parentGeoJson) : parentGeoJson;
        const geojsonObj = parsed.type === 'FeatureCollection' || parsed.type === 'Feature'
          ? parsed
          : { type: 'Feature', properties: {}, geometry: parsed };

        const parentLayer = L.geoJSON(geojsonObj, {
          style: {
            color: '#1e3a8a', // Dark blue border
            weight: 3,
            dashArray: '5, 5',
            fillColor: '#3b82f6', // Light blue fill
            fillOpacity: 0.08,
          }
        });
        parentLayer.addTo(map);
        layersRef.current.push(parentLayer);
        parentLayer.bindTooltip("Ranh giới cấp trên (Bao quanh)", { sticky: true });
        
        const bounds = parentLayer.getBounds();
        if (bounds.isValid()) {
          map.fitBounds(bounds, { padding: [30, 30] });
        }
      } catch (e) {
        console.error("Failed to render parentGeoJson:", e);
      }
    }

    // Render peer boundaries
    if (peerGeometries && peerGeometries.length > 0) {
      peerGeometries.forEach(peer => {
        try {
          const parsed = typeof peer.geo_json === 'string' ? JSON.parse(peer.geo_json) : peer.geo_json;
          const geojsonObj = parsed.type === 'FeatureCollection' || parsed.type === 'Feature'
            ? parsed
            : { type: 'Feature', properties: {}, geometry: parsed };

          const peerLayer = L.geoJSON(geojsonObj, {
            style: {
              color: peer.color || '#4b5563', // Gray border
              weight: 2,
              fillColor: peer.color || '#9ca3af', // Gray fill
              fillOpacity: 0.15,
            }
          });
          peerLayer.addTo(map);
          layersRef.current.push(peerLayer);
          peerLayer.bindTooltip(peer.name, { sticky: true });
        } catch (e) {
          console.error("Failed to render peer geometry:", e);
        }
      });
    }

    return () => {
      // eslint-disable-next-line react-hooks/exhaustive-deps
      layersRef.current.forEach(layer => map.removeLayer(layer));
      layersRef.current = [];
    };
  }, [map, parentGeoJson, peerGeometries]);

  return null;
}

export interface AreaDrawMapProps {
  /** GeoJSON string hiện tại (khi edit) */
  initialGeoJson?: string;
  /** Callback khi người dùng vẽ/sửa: trả về GeoJSON string + diện tích m² */
  onChange: (geoJsonStr: string, areaM2: number) => void;
  height?: string;
  readOnly?: boolean;
  /** Ranh giới cấp trên bao quanh */
  parentGeoJson?: string | null;
  /** Các ranh giới cùng cấp xung quanh */
  peerGeometries?: Array<{ id: string; name: string; geo_json: string; color?: string }>;
}

export default function AreaDrawMap({
  initialGeoJson,
  onChange,
  height = '400px',
  readOnly = false,
  parentGeoJson,
  peerGeometries
}: AreaDrawMapProps) {
  const featureGroupRef = useRef<L.FeatureGroup>(null);
  const [areaM2, setAreaM2] = useState<number>(0);
  const { containerRef, isFullscreen, toggleFullscreen, fullscreenSx } = useFullscreenBox<HTMLDivElement>();
  const { defaultMapLat, defaultMapLng } = useSystemSettings();

  // Parse initial geojson
  const parsedInitial: GeoJSON.FeatureCollection | null = geometryToFeatureCollection(initialGeoJson);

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
    <Box sx={{ height, display: 'flex', flexDirection: 'column' }}>
      <Box
        ref={containerRef}
        sx={isFullscreen ? {
          ...fullscreenSx,
          borderRadius: 0,
          overflow: 'hidden',
          border: '1px solid',
          borderColor: 'divider',
        } : {
          flex: 1,
          minHeight: 0,
          width: '100%',
          borderRadius: 2,
          overflow: 'hidden',
          border: '1px solid',
          borderColor: 'divider',
          position: 'relative',
        }}
      >
        <Tooltip title={isFullscreen ? 'Thu nhỏ' : 'Mở rộng toàn màn hình'}>
          <IconButton
            size="small"
            onClick={toggleFullscreen}
            sx={{
              position: 'absolute',
              bottom: 8,
              right: 8,
              zIndex: 1000,
              bgcolor: 'background.paper',
              boxShadow: 1,
              '&:hover': { bgcolor: 'background.paper' },
            }}
          >
            <i className={isFullscreen ? 'ri-fullscreen-exit-line' : 'ri-fullscreen-line'} />
          </IconButton>
        </Tooltip>
        <MapContainer
          center={[defaultMapLat || 16.0471, defaultMapLng || 108.2068]}
          zoom={13}
          // zoomSnap=0: cho phép mức zoom lẻ (thập phân) để zoom liên tục, không giật về mức nguyên.
          zoomSnap={0}
          zoomDelta={0.5}
          // wheelPxPerZoomLevel mặc định của Leaflet là 60 — một nấc cuộn chuột thường gửi
          // deltaY ~100, tức đổi >1 mức zoom/nấc, cảm giác "nhảy". Tăng lên 120 để mỗi nấc
          // cuộn đổi zoom ít hơn, mượt hơn (đánh đổi: cuộn nhiều nấc hơn để zoom cùng mức).
          wheelPxPerZoomLevel={120}
          wheelDebounceTime={40}
          style={{ height: '100%', width: '100%' }}
          scrollWheelZoom
        >
          <TileLayer {...GOOGLE_MAPS_STREET_TILE} />
          <SovereigntyIslandLabels />
          <InvalidateOnResize trigger={isFullscreen} />
          <CenterMapOnSettings defaultLat={defaultMapLat} defaultLng={defaultMapLng} hasInitialFeatures={!!parsedInitial?.features?.length} />
          <FitBounds geojson={parsedInitial} />
          <StaticLayers parentGeoJson={parentGeoJson} peerGeometries={peerGeometries} />
          <FeatureGroup ref={onFeatureGroupReady}>
            {!readOnly && (
              <DrawControl
                featureGroupRef={featureGroupRef}
                onGeometryChange={handleChange}
                polygonOnly
                parentGeoJson={parentGeoJson}
                parsedInitial={parsedInitial}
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

