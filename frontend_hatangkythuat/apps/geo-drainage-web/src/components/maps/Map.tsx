'use client'

import React, { useRef, useEffect, useCallback } from 'react'
import { MapContainer, TileLayer, FeatureGroup, GeoJSON, Popup, useMap } from 'react-leaflet'
import { Geometry, FeatureCollection } from 'geojson';
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'
import 'leaflet-draw/dist/leaflet.draw.css'

// Cần thiết để leaflet-draw có thể hoạt động chính xác
if (typeof window !== 'undefined') {
    ; (window as any).L = L
}
import 'leaflet-draw'
import { useSystemSettings } from '@/lib/hooks/useSystemSettings'
import SovereigntyIslandLabels from './SovereigntyIslandLabels'
import { GOOGLE_MAPS_STREET_TILE } from '@/config/basemaps'
import { fixLeafletDefaultIcon } from './leafletSetup'

fixLeafletDefaultIcon()

export interface MapProps {
    center?: [number, number]
    zoom?: number
    height?: string
    editable?: boolean
    onGeometryChange?: (geojson: GeoJSON.FeatureCollection) => void
    onMeasurement?: (data: { totalArea: number; totalLength: number; count: number }) => void
    projects?: Array<{
        id: string
        name: string
        status: string
        statusLabel: string
        sector: string
        sectorColor: string
        geometry: GeoJSON.FeatureCollection | null
    }>
    initialGeojson?: GeoJSON.FeatureCollection | null
    flyToGeoJson?: GeoJSON.FeatureCollection | null
    value?: FeatureCollection<Geometry>;
}

function DrawControl({
    featureGroupRef,
    onGeometryChange,
    onMeasurement,
}: {
    featureGroupRef: React.RefObject<L.FeatureGroup>
    onGeometryChange?: (geojson: GeoJSON.FeatureCollection) => void
    onMeasurement?: (data: { totalArea: number; totalLength: number; count: number }) => void
}) {
    const map = useMap() // Lấy map instance chuẩn từ react-leaflet
    const drawControlRef = useRef<any>(null)

    useEffect(() => {
        const fg = featureGroupRef.current
        if (!fg || !map) return // Kiểm tra cả fg và map

        if (drawControlRef.current) {
            map.removeControl(drawControlRef.current)
        }

        const drawControl = new (L.Control as any).Draw({
            position: 'topright',
            draw: {
                polyline: { shapeOptions: { color: '#1976d2', weight: 3 } },
                polygon: { allowIntersection: false, shapeOptions: { color: '#2e7d32', weight: 2, fillOpacity: 0.3 } },
                circle: false,
                circlemarker: false,
                rectangle: { shapeOptions: { color: '#f9a825', weight: 2, fillOpacity: 0.3 } },
                marker: true,
            },
            edit: {
                featureGroup: fg,
                remove: true,
            },
        })

        drawControlRef.current = drawControl
        map.addControl(drawControl)

        const extractGeojson = () => {
            if (!fg) return
            const data = fg.toGeoJSON() as GeoJSON.FeatureCollection
            onGeometryChange?.(data)

            // Calculate measurements
            let totalArea = 0
            let totalLength = 0
            let count = 0
            fg.eachLayer((layer: any) => {
                count++
                if (layer instanceof L.Polygon) {
                    // Area in m² using Leaflet's geodesic area calculation
                    const latlngs = layer.getLatLngs()[0] as L.LatLng[]
                    totalArea += L.GeometryUtil ? (L as any).GeometryUtil.geodesicArea(latlngs) : 0
                    // Fallback: use simplified Shoelace if GeometryUtil unavailable
                    if (!totalArea && latlngs.length >= 3) {
                        let area = 0
                        for (let i = 0; i < latlngs.length; i++) {
                            const j = (i + 1) % latlngs.length
                            area += latlngs[i].lng * latlngs[j].lat - latlngs[j].lng * latlngs[i].lat
                        }
                        totalArea += Math.abs(area / 2) * 111320 * 111320 * Math.cos(latlngs[0].lat * Math.PI / 180)
                    }
                }
                if (layer instanceof L.Polyline && !(layer instanceof L.Polygon)) {
                    const latlngs = layer.getLatLngs() as L.LatLng[]
                    for (let i = 1; i < latlngs.length; i++) {
                        totalLength += latlngs[i - 1].distanceTo(latlngs[i])
                    }
                }
            })
            onMeasurement?.({ totalArea, totalLength, count })
        }

        map.on(L.Draw.Event.CREATED, (e: any) => {
            fg.addLayer(e.layer)
            extractGeojson()
        })
        map.on(L.Draw.Event.EDITED, extractGeojson)
        map.on(L.Draw.Event.DELETED, extractGeojson)

        return () => {
            if (map && drawControlRef.current) {
                try {
                    map.removeControl(drawControlRef.current)
                } catch { }
            }
            map.off(L.Draw.Event.CREATED)
            map.off(L.Draw.Event.EDITED)
            map.off(L.Draw.Event.DELETED)
        }
    }, [featureGroupRef, onGeometryChange, onMeasurement])

    return null
}

// Tạo component MapFitBounds để điều khiển map instance
function MapFitBounds({ geojson }: { geojson?: GeoJSON.FeatureCollection | null }) {
    const map = useMap()

    useEffect(() => {
        if (geojson && geojson.features && geojson.features.length > 0) {
            try {
                const layer = L.geoJSON(geojson)
                const bounds = layer.getBounds()

                if (bounds.isValid()) {
                    // padding giúp map không bị sát mép biên màn hình
                    map.fitBounds(bounds, { padding: [50, 50], animate: true, duration: 1 })
                }
            } catch (err) {
                console.warn("Could not calculate bounds for the given GeoJSON", err)
            }
        }
    }, [geojson, map])

    return null
}

export default function UrbanMap({
    center,
    zoom = 13,
    height = '500px',
    editable = true,
    onGeometryChange,
    onMeasurement,
    projects,
    initialGeojson,
    flyToGeoJson,
}: MapProps) {
    const featureGroupRef = useRef<L.FeatureGroup>(null)
    const { defaultMapLat, defaultMapLng } = useSystemSettings()
    const mapCenter = center ?? [defaultMapLat, defaultMapLng]

    const onFeatureGroupReady = useCallback((ref: L.FeatureGroup | null) => {
        if (ref) {
            (featureGroupRef as any).current = ref

            // Load initial geojson if provided
            if (initialGeojson && initialGeojson.features.length > 0) {
                const geoJsonLayer = L.geoJSON(initialGeojson)
                geoJsonLayer.eachLayer((layer) => {
                    ref.addLayer(layer)
                })
            }
        }
    }, [initialGeojson])

    return (
        <div style={{ height, width: '100%', borderRadius: '12px', overflow: 'hidden', border: '1px solid #e0e0e0' }}>
            <MapContainer
                center={mapCenter}
                zoom={zoom}
                zoomSnap={0}
                zoomDelta={0.5}
                wheelPxPerZoomLevel={60}
                wheelDebounceTime={40}
                style={{ height: '100%', width: '100%' }}
                scrollWheelZoom={true}
            >
                <TileLayer {...GOOGLE_MAPS_STREET_TILE} keepBuffer={4} updateWhenZooming={false} />

                <SovereigntyIslandLabels />

                {/* Component để tự động fly-to */}
                <MapFitBounds geojson={flyToGeoJson} />

                {editable && (
                    <FeatureGroup ref={onFeatureGroupReady}>
                        <DrawControl featureGroupRef={featureGroupRef} onGeometryChange={onGeometryChange} onMeasurement={onMeasurement} />
                    </FeatureGroup>
                )}

                {projects && projects.map(project => {
                    if (!project.geometry || !project.geometry.features?.length) return null
                    return (
                        <GeoJSON
                            key={project.id}
                            data={project.geometry}
                            style={() => ({
                                color: project.sectorColor,
                                weight: 3,
                                fillOpacity: 0.25,
                                fillColor: project.sectorColor,
                            })}
                            onEachFeature={(feature, layer) => {
                                layer.bindPopup(`
                  <div style="min-width: 200px;">
                    <h4 style="margin: 0 0 8px; color: ${project.sectorColor}; font-size: 14px; font-weight: 600;">${project.name}</h4>
                    <p style="margin: 0 0 4px; font-size: 12px; color: #666;">Lĩnh vực: <strong>${project.sector}</strong></p>
                    <p style="margin: 0; font-size: 12px; color: #666;">Trạng thái: <span style="color: ${project.sectorColor}; font-weight: 600;">${project.statusLabel}</span></p>
                  </div>
                `)
                            }}
                        />
                    )
                })}
            </MapContainer>
        </div>
    )
}