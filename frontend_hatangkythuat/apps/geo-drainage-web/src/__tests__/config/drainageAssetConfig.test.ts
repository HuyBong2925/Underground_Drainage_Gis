import { describe, expect, it } from 'vitest'
import {
  buildDrainagePropertiesGeojson,
  getDrainageGeometryType,
  resolveDrainageAssetSubtype,
} from '@/config/drainageAssetConfig'

describe('drainageAssetConfig', () => {
  it('resolves subtype from Vietnamese layer name', () => {
    const subtype = resolveDrainageAssetSubtype(
      [{ id: 'layer-1', name: 'Hố ga thu nước' }],
      'layer-1'
    )

    expect(subtype).toBe('Catch Basin')
  })

  it('resolves wastewater treatment and water treatment plants from Vietnamese layer name', () => {
    const subtype1 = resolveDrainageAssetSubtype(
      [{ id: 'layer-w', name: 'Nhà máy xử lý nước thải tập trung' }],
      'layer-w'
    )
    expect(subtype1).toBe('Water Treatment Plant')

    const subtype2 = resolveDrainageAssetSubtype(
      [{ id: 'layer-ww', name: 'Trạm xử lý nước thải' }],
      'layer-ww'
    )
    expect(subtype2).toBe('Wastewater Treatment Station')
  })

  it('resolves storm and wastewater pipes from Vietnamese layer name', () => {
    const subtype1 = resolveDrainageAssetSubtype(
      [{ id: 'layer-storm', name: 'Thoát nước mưa' }],
      'layer-storm'
    )
    expect(subtype1).toBe('Drain Pipe')

    const subtype2 = resolveDrainageAssetSubtype(
      [{ id: 'layer-waste', name: 'Thoát nước thải' }],
      'layer-waste'
    )
    expect(subtype2).toBe('Drain Pipe')
  })

  it('falls back to documented layer order when layer name is unknown', () => {
    const subtype = resolveDrainageAssetSubtype(
      [
        { id: 'a', name: 'Unknown A' },
        { id: 'b', name: 'Unknown B' },
      ],
      'b'
    )

    expect(subtype).toBe('Catch Basin')
  })

  it('resolves water supply subtype from Vietnamese layer name, not drainage matchers', () => {
    const subtype = resolveDrainageAssetSubtype(
      [{ id: 'layer-valve', name: '[Cấp nước] Van cấp nước' }],
      'layer-valve',
      true
    )

    expect(subtype).toBe('Water Valve')
  })

  it('falls back to Water Pipe (not Catch Basin) when water supply layer name is unknown', () => {
    const subtype = resolveDrainageAssetSubtype(
      [
        { id: 'a', name: '[Thoát nước] Unknown A' },
        { id: 'b', name: '[Cấp nước] Unknown B' },
      ],
      'b',
      true
    )

    expect(subtype).toBe('Water Pipe')
  })

  it('maps drainage subtypes to geometry types', () => {
    expect(getDrainageGeometryType('Drain Pipe')).toBe('LineString')
    expect(getDrainageGeometryType('Drainage Channel')).toBe('LineString')
    expect(getDrainageGeometryType('Retention Pond')).toBe('Polygon')
    expect(getDrainageGeometryType('Pumping Station')).toBe('Point')
    expect(getDrainageGeometryType('Water Treatment Plant')).toBe('Point')
    expect(getDrainageGeometryType('Wastewater Treatment Station')).toBe('Point')
  })

  it('builds line properties from Drainage Asset Spec style', () => {
    const props = buildDrainagePropertiesGeojson('LineString', {
      line_color: '#123456',
      line_width: 7,
      line_dash: 'dashed',
    })

    expect(props.stroke).toBe('#123456')
    expect(props.strokeWidth).toBe('7')
    expect(props.styleStroke).toBe('dashed')
  })

  it('builds polygon properties from Drainage Asset Spec style', () => {
    const props = buildDrainagePropertiesGeojson('Polygon', {
      polygon_fill_color: '#90CAFA',
      polygon_stroke_color: '#1565C0',
      polygon_fill_opacity: 0.42,
    })

    expect(props.fill).toBe('#90CAFA')
    expect(props.stroke).toBe('#1565C0')
    expect(props.fillOpacity).toBe(0.42)
  })
})
