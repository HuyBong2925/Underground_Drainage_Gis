import React, { useEffect, useMemo, useState, useCallback } from 'react';
import { useForm, Controller } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { useUndergroundStore } from '@/lib/store/DrainageContext';
import { toast } from 'react-toastify';
import TextField from '@mui/material/TextField';
import MenuItem from '@mui/material/MenuItem';
import Box from '@mui/material/Box';
import Tabs from '@mui/material/Tabs';
import Tab from '@mui/material/Tab';
import Typography from '@mui/material/Typography';
import Button from '@mui/material/Button';
import CircularProgress from '@mui/material/CircularProgress';
import Paper from '@mui/material/Paper';
import dynamic from 'next/dynamic';
import { drainageApi, uploadModelToS3 } from '../lib/services/api';
import { unitApi, routeApi } from '../lib/services/greenTreeApi';
import { drainageMapStyleApi } from '@/lib/services/drainageApi';
import { undergroundApi, InfrastructureTypeCode } from '@/lib/services/undergroundApi';
import { waterSupplyGisApi } from '@/lib/services/waterSupplyApi';
import { useSystemSettings } from '@/lib/hooks/useSystemSettings';
import { DEFAULT_3D_MODELS, DEFAULT_OBJECT_3D } from '../lib/mocks/drainageMock';
import type { DrainageAssetSpec } from '@/models/drainage-asset';
import {
  DRAINAGE_SUBTYPE_LABEL,
  buildDrainagePropertiesGeojson,
  getDrainageGeometryType,
  resolveDrainageAssetSubtype,
} from '@/config/drainageAssetConfig';
import { isGeometryInBoundary } from '@/utils/boundaryGeojson';

/** Fields ẩn khỏi form (đã được map sang context fields riêng hoặc hiển thị kèm trường khác) */
const HIDDEN_FIELDS = new Set([
  // Projects
  'IDPROJECT', 'PROJECTID', 'project_id',
  // Roads
  'IDROAD', 'ROADID', 'road_id',
  // Area/Regions
  'IDAREA', 'IDREGION', 'AREA_CODE', 'areaCode',
  // Directories
  'IDDIRECTORY', 'id_directory', 'iddirectory',
  // Specs
  'IDSPEC', 'SPEC_ID', 'spec_id', 'specId',
  // Catchment Zones
  'CATCHMENTZONE', 'CATCHMENT_ZONE', 'catchmentZone',
  // Subzones
  'DRAINAGESUBZONE', 'DRAINAGE_SUBZONE', 'drainageSubzone',
  // Management & Execution Units
  'DONVIQUANLY', 'MANAGEMENTUNITSID', 'MANAGEMENT_UNITS_ID',
  'DONVIVANHANH', 'EXECUTIONUNITSID', 'EXECUTION_UNITS_ID',
  'supervision_units_id'
]);

/**
 * Context fields: render dạng Select với data từ options prop.
 * Key = field.name (lowercase) → optionsKey tương ứng trong DynamicFormProps.options
 * disableOnEdit: true = field bị disabled khi ở chế độ Edit
 */
const CONTEXT_FIELDS: Record<string, { optionsKey: string; disableOnEdit?: boolean }> = {
  projectid:            { optionsKey: 'projects' },
  roadid:               { optionsKey: 'roads' },
  area_code:            { optionsKey: 'regions' },
  catchment_zone:       { optionsKey: 'catchmentZones' },
  catchmentzone:        { optionsKey: 'catchmentZones' },
  drainage_subzone:     { optionsKey: 'drainageSubzones' },
  drainagesubzone:      { optionsKey: 'drainageSubzones' },
  iddirectory:          { optionsKey: 'directories', disableOnEdit: true },
  speciesid:            { optionsKey: 'species' },
  managementunitsid:    { optionsKey: 'managementUnits' },
  management_units_id:  { optionsKey: 'managementUnits' },
  donviquanly:          { optionsKey: 'managementUnits' },
  executionunitsid:     { optionsKey: 'executionUnits' },
  execution_units_id:   { optionsKey: 'executionUnits' },
  donvivanhanh:         { optionsKey: 'executionUnits' },
};

/**
 * Dynamic select fields: render dạng Select với data fetch từ Frappe API.
 * Key = field.codeProperties hoặc field.name → fetchKey tương ứng trong dynamicSelectOptions
 * Cũng fallback dùng options prop nếu có.
 */
const DYNAMIC_SELECT_FIELDS: Record<string, { fetchKey: string; label: string }> = {
  LOAICAY:       { fetchKey: 'species',          label: 'Loại cây' },
  DONVIQUANLY:   { fetchKey: 'managementUnits',  label: 'Đơn vị quản lý' },
  DONVIVANHANH:  { fetchKey: 'executionUnits',   label: 'Đơn vị vận hành' },
  TUYENDUONG:    { fetchKey: 'routes',           label: 'Tuyến đường' },
};

/** Tất cả field names liên quan context (dùng để lọc trong mapping mode) */
const ALL_CONTEXT_FIELD_NAMES = new Set([
  ...HIDDEN_FIELDS,
  ...Object.keys(CONTEXT_FIELDS),
  'projectId', 'roadId', 'area_code', 'idDirectory',
]);

/**
 * Mapping: schema field.name → form field alias.
 * Khi initialValues chứa IDPROJECT, cần set thêm form value 'projectId', v.v.
 */
const FIELD_TO_FORM_ALIAS: Record<string, string> = {
  IDPROJECT:          'projectId',
  PROJECTID:          'projectId',
  IDROAD:             'roadId',
  ROADID:             'roadId',
  IDREGION:           'area_code',
  IDAREA:             'area_code',
  AREA_CODE:          'area_code',
  CATCHMENTZONE:      'catchment_zone',
  CATCHMENT_ZONE:     'catchment_zone',
  DRAINAGESUBZONE:    'drainage_subzone',
  DRAINAGE_SUBZONE:   'drainage_subzone',
  IDDIRECTORY:        'idDirectory',
  IDSPEC:             'spec_id',
  SPEC_ID:            'spec_id',
  management_units_id: 'management_units_id',
  DONVIQUANLY:        'management_units_id',
  execution_units_id: 'execution_units_id',
  DONVIVANHANH:       'execution_units_id',
};

/** Config cho 3 trường số ở tab 3D — dễ thêm/sửa */
const MODEL_3D_FIELDS = [
  { key: 'bearing', label: 'Góc quay',   helper: 'Góc quay 0-360°',       min: 0,   max: 360, step: 1 },
  { key: 'scale',   label: 'Kích thước', helper: 'Kích thước (mặc định: 1)', min: 0.1, max: 10,  step: 0.1 },
  { key: 'height',  label: 'Độ cao',     helper: 'Độ cao so với mặt đất',  min: 0,   max: 500, step: 0.5 },
] as const;

// Dynamic import để tránh SSR issues với Cesium
const LocationPickerMap = dynamic(() => import('./maps/LocationPickerMap'), {
  ssr: false,
  loading: () => (
    <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', height: 450, bgcolor: '#f5f5f5' }}>
      <CircularProgress />
    </Box>
  ),
});

interface DynamicFormProps {
  onSubmit: (data: any) => void;
  options: {
    projects?: any[];
    roads?: any[];
    regions?: any[];
    directories?: any[];
    species?: any[];
    catchmentZones?: any[];
    drainageSubzones?: any[];
    managementUnits?: any[];
    executionUnits?: any[];
    assetSpecs?: DrainageAssetSpec[];
  };
  initialValues?: any[];
  initialObject3D?: {
    modelUrl?: string;
    model_3d_file?: string;
    bearing?: number;
    scale?: number;
    height?: number;
    elevation?: number;
  };
  initialGeometry?: {
    type: string;
    coordinates: any;
  };
  isMappingMode?: boolean;
  geoJsonProperties?: string[];
  /** Khi true, tất cả các field sẽ bị disable (view-only mode) */
  readOnly?: boolean;
  /** Variant hiển thị: 'dialog' (mặc định, có map), 'drawer' (không có map, compact), hoặc 'page' (layout nguyên trang, cuộn toàn trang, map lớn) */
  variant?: 'dialog' | 'drawer' | 'page';
  appMode?: 'tree' | 'drainage';
  onCancel?: () => void;
  isSubmitting?: boolean;
  editingAssetId?: string;
  infrastructureType?: InfrastructureTypeCode;
}

const DEFAULT_LOCATION: [number, number] = [108.2068, 16.0471];

function TabPanel({ children, value, index }: { children: React.ReactNode; value: number; index: number }) {
  return (
    <div role="tabpanel" hidden={value !== index} style={{ paddingTop: 16 }}>
      {value === index && children}
    </div>
  );
}

export default function DynamicForm({ onSubmit, onCancel, options, initialValues, initialObject3D, initialGeometry, isMappingMode, geoJsonProperties, readOnly = false, variant = 'dialog', appMode = 'drainage', isSubmitting = false, editingAssetId, infrastructureType }: DynamicFormProps) {
  const filters = useUndergroundStore((state) => state.filters);
  const schemaMetadata = useUndergroundStore((state) => state.schemaMetadata);
  const [formSchema, setFormSchema] = useState<any>(null);
  const [tabIndex, setTabIndex] = useState(0);
  const [existingAssets, setExistingAssets] = useState<any[]>([]);

  const { defaultMapLat, defaultMapLng } = useSystemSettings();
  const systemDefaultLocation = useMemo<[number, number]>(() => {
    if (defaultMapLng && defaultMapLat) {
      return [defaultMapLng, defaultMapLat];
    }
    return DEFAULT_LOCATION;
  }, [defaultMapLng, defaultMapLat]);

  // Location state for map
  const [location, setLocation] = useState<any>(
    initialGeometry?.type ? initialGeometry : (initialGeometry?.coordinates || DEFAULT_LOCATION)
  );

  useEffect(() => {
    if (!initialGeometry?.coordinates && defaultMapLng && defaultMapLat) {
      setLocation((current: any) => {
        if (
          !current ||
          !current.coordinates ||
          (Array.isArray(current.coordinates) && current.coordinates[0] === DEFAULT_LOCATION[0] && current.coordinates[1] === DEFAULT_LOCATION[1]) ||
          (Array.isArray(current) && current[0] === DEFAULT_LOCATION[0] && current[1] === DEFAULT_LOCATION[1])
        ) {
          return [defaultMapLng, defaultMapLat];
        }
        return current;
      });
    }
  }, [defaultMapLng, defaultMapLat, initialGeometry]);

  // 3D model state
  const [model3D, setModel3D] = useState({
    modelTemplate: initialObject3D?.modelUrl || initialObject3D?.model_3d_file || DEFAULT_OBJECT_3D.modelUrl,
    image2DUrl: undefined as string | undefined,
    customModelUrl: '',
    isCustomUpload: false,
    isUploading: false,
    bearing: initialObject3D?.bearing ?? DEFAULT_OBJECT_3D.bearing,
    scale: initialObject3D?.scale ?? DEFAULT_OBJECT_3D.scale,
    height: initialObject3D?.elevation ?? initialObject3D?.height ?? DEFAULT_OBJECT_3D.height,
  });

  const { modelTemplate, image2DUrl, customModelUrl, isCustomUpload, isUploading, bearing: bearing3D, scale: scale3D, height: height3D } = model3D;

  // 3D state setters map — dùng cho config-driven render
  const model3DState: Record<string, { value: number; set: (v: number) => void }> = {
    bearing: { value: bearing3D, set: (v: number) => setModel3D(p => ({ ...p, bearing: v })) },
    scale:   { value: scale3D,   set: (v: number) => setModel3D(p => ({ ...p, scale: v })) },
    height:  { value: height3D,  set: (v: number) => setModel3D(p => ({ ...p, height: v })) },
  };

  /** Áp dụng model URL vào state — tập trung logic chung cho initialObject3D và species auto-fill */
  const applyModelUrl = useCallback((url: string | undefined | null, bearing: number, scale: number, elevation: number) => {
    setModel3D(p => {
      let nextTemplate = DEFAULT_OBJECT_3D.modelUrl;
      let nextCustomUpload = false;
      let nextCustomUrl = '';

      if (url) {
        const isKnown = DEFAULT_3D_MODELS.some(m => m.url === url);
        if (isKnown) {
          nextTemplate = url;
        } else {
          nextCustomUpload = true;
          nextCustomUrl = url;
          nextTemplate = 'custom';
        }
      }

      return {
        ...p,
        modelTemplate: nextTemplate,
        isCustomUpload: nextCustomUpload,
        customModelUrl: nextCustomUrl,
        bearing,
        scale,
        height: elevation,
      };
    });
  }, []);

  // Dropdown options for dynamic fields (LOAICAY, DONVIQUANLY, DONVIVANHANH, TUYENDUONG)
  const [dynamicSelectOptions, setDynamicSelectOptions] = useState<Record<string, { value: string; label: string }[]>>({});
  // Species detail map for auto-filling 3D/2D defaults when user selects a tree species
  const [speciesDetailMap, setSpeciesDetailMap] = useState<Record<string, { default_model_3d_url?: string; default_3d_properties?: string; default_2d?: string }>>({});
  const [specsMap, setSpecsMap] = useState<Record<InfrastructureTypeCode, any[]>>({
    DRAINAGE: [],
    WATER_SUPPLY: [],
    ELECTRIC_CABLE: [],
    TELECOM_CABLE: [],
  });

  useEffect(() => {
    const fetchDynamicOptions = async () => {
      try {
        if (appMode === 'drainage') {
          const [drainSpecList, wsSpecList, electricSpecList, telecomSpecList, unitsList, routesList] = await Promise.all([
            undergroundApi.getAssetSpecs('DRAINAGE'),
            undergroundApi.getAssetSpecs('WATER_SUPPLY'),
            undergroundApi.getAssetSpecs('ELECTRIC_CABLE'),
            undergroundApi.getAssetSpecs('TELECOM_CABLE'),
            unitApi.list({ fields: ['name', 'unit_code', 'unit_name', 'unit_type'], filters: { is_active: 1 }, limit_page_length: 0 }),
            routeApi.list({ fields: ['name', 'route_code', 'route_name'], filters: { is_active: 1 }, limit_page_length: 0 }),
          ]);

          const mgmtUnits = unitsList.filter((u: any) => ['Government Management Office', 'Management Unit'].includes(u.unit_type));
          const execUnits = unitsList.filter((u: any) => ['Execution Unit'].includes(u.unit_type));

          setSpecsMap({
            DRAINAGE: drainSpecList || [],
            WATER_SUPPLY: wsSpecList || [],
            ELECTRIC_CABLE: electricSpecList || [],
            TELECOM_CABLE: telecomSpecList || [],
          });
          setDynamicSelectOptions({
            managementUnits: mgmtUnits.map((u: any) => ({ value: u.name || u.unit_name || u.unit_code, label: u.unit_name || u.unit_code || u.name })),
            executionUnits: execUnits.map((u: any) => ({ value: u.name || u.unit_name || u.unit_code, label: u.unit_name || u.unit_code || u.name })),
            routes: routesList.map((r: any) => ({ value: r.name || r.route_name || r.route_code, label: r.route_name || r.route_code || r.name })),
          });
          return;
        }
      } catch (err) {
        console.error('Failed to fetch dynamic select options:', err);
      }
    };
    fetchDynamicOptions();
  }, [appMode]);

  // 1. If initialValues is provided (Edit mode), use it as the schema source
  useEffect(() => {
    if (initialValues && initialValues.length > 0) {
      setFormSchema({ fields: initialValues });
    }
  }, [initialValues]);

  // Initialize 3D fields from initialObject3D
  useEffect(() => {
    if (initialObject3D) {
      applyModelUrl(
        initialObject3D.modelUrl || initialObject3D.model_3d_file,
        initialObject3D.bearing ?? 0,
        initialObject3D.scale ?? 1,
        initialObject3D.elevation ?? initialObject3D.height ?? 0
      );
    }
  }, [initialObject3D, applyModelUrl]);

  // Initialize location from initialGeometry
  useEffect(() => {
    if (initialGeometry?.coordinates) {
      setLocation(initialGeometry.type ? initialGeometry : initialGeometry.coordinates);
    }
  }, [initialGeometry]);

  // 2. Define the active schema: prioritize local form changes, fallback to global
  const activeSchema = formSchema || schemaMetadata;

  const deduplicatedFields = useMemo(() => {
    if (!activeSchema?.fields) return [];

    const hasMgmtUnit = activeSchema.fields.some((f: any) => f.name === 'management_units_id');
    const hasExecUnit = activeSchema.fields.some((f: any) => f.name === 'execution_units_id');

    return activeSchema.fields.filter((field: any) => {
      if (field.name === 'DONVIQUANLY' && hasMgmtUnit) return false;
      if (field.name === 'DONVIVANHANH' && hasExecUnit) return false;
      return true;
    });
  }, [activeSchema]);

  const normalizedOptions = useMemo(() => ({
    projects: Array.isArray(options?.projects) ? options.projects : [],
    roads: Array.isArray(options?.roads) ? options.roads : [],
    regions: Array.isArray(options?.regions) ? options.regions : [],
    directories: Array.isArray(options?.directories) ? options.directories : [],
    species: Array.isArray(options?.species) ? options.species : [],
    catchmentZones: Array.isArray(options?.catchmentZones) ? options.catchmentZones : [],
    drainageSubzones: Array.isArray(options?.drainageSubzones) ? options.drainageSubzones : [],
    managementUnits: Array.isArray(options?.managementUnits) ? options.managementUnits : [],
    executionUnits: Array.isArray(options?.executionUnits) ? options.executionUnits : [],
    assetSpecs: Array.isArray(options?.assetSpecs) ? options.assetSpecs : [],
  }), [options]);

  const dynamicSchema = useMemo(() => {
    if (!activeSchema || !activeSchema.fields) return z.object({});

    const shape: any = {};
    activeSchema.fields.forEach((field: any) => {
      let validator: any = z.any();
      if (isMappingMode) {
        // TRONG CHẾ ĐỘ MAPPING: Mọi trường chỉ là chuỗi văn bản (Tên Key của JSON)
        // và đều là không bắt buộc (vì người dùng có thể chọn "-- Bỏ qua --")
        validator = z.any(); 
      }
      else {
          if (field.required) {
            validator = z.string().min(1, `${field.label} is required`).or(z.number());
        } else {
            validator = z.string().optional().or(z.number().optional());
        }
      }
      shape[field.name] = validator;
    });

    return z.object(shape).refine((data) => {
      if (isMappingMode) return true;
      return data.projectId || data.roadId || data.area_code || data.idDirectory;
    }, {
      message: "At least one context (Project, Road, Region, or Directory) must be specified.",
      path: ["projectId"]
    });
  }, [activeSchema]);

  const { handleSubmit, setValue, control, formState: { errors, dirtyFields }, watch } = useForm<any>({
    resolver: zodResolver(dynamicSchema as any),
  });

  const selectedAreaCode = watch('area_code');
  const selectedCatchmentZone = watch('catchment_zone');
  const selectedSubzoneId = watch('drainage_subzone');

  // Đồng bộ giá trị dự án/tuyến đường/khu vực/lưu vực/tiểu lưu vực và các trường khác vào RHF qua setValue
  useEffect(() => {
    if (!initialValues || initialValues.length === 0) return;

    // 1. Đồng bộ các giá trị thuộc tính động ban đầu (chỉ khi có giá trị khác rỗng)
    initialValues.forEach((field: any) => {
      if (field.value !== undefined && field.value !== null && field.value !== '') {
        setValue(field.name, field.value);
        const alias = FIELD_TO_FORM_ALIAS[field.name];
        if (alias) setValue(alias, field.value);
      } else if (field.name.toUpperCase() === 'NAMXAYDUNG') {
        const currentYear = String(new Date().getFullYear());
        setValue(field.name, currentYear);
      }
    });

    // 2. Lấy các giá trị đã chuẩn hóa để xử lý logic dẫn xuất
    const getVal = (name: string) => {
      // 1. Tìm trực tiếp bằng tên trường
      const direct = initialValues.find((f: any) => f.name === name)?.value;
      if (direct !== undefined && direct !== null && direct !== '') return direct;

      // 2. Tìm qua các alias từ GIS (ví dụ: IDPROJECT, IDROAD, IDAREA, IDREGION, v.v.)
      const aliasField = initialValues.find((f: any) => {
        const alias = FIELD_TO_FORM_ALIAS[f.name];
        return alias === name;
      });
      return aliasField?.value ?? '';
    };

    const projVal = getVal('projectId');
    const roadVal = getVal('roadId');
    const catchmentVal = getVal('catchment_zone');
    const subzoneVal = getVal('drainage_subzone');
    const idDirectoryVal = getVal('idDirectory');
    const specIdVal = getVal('spec_id');
    const mgmtUnitVal = getVal('management_units_id');
    const execUnitVal = getVal('execution_units_id');
    let areaVal = getVal('area_code');

    // Tự động suy ra khu vực từ lưu vực nếu khu vực bị trống
    if (!areaVal && catchmentVal) {
      const zone = normalizedOptions.catchmentZones.find((z: any) => String(z.id) === String(catchmentVal));
      if (zone?.area_code) {
        areaVal = zone.area_code;
      }
    }

    if (projVal) setValue('projectId', projVal);
    if (roadVal) setValue('roadId', roadVal);
    if (areaVal) setValue('area_code', areaVal);
    if (catchmentVal) setValue('catchment_zone', catchmentVal);
    if (subzoneVal) setValue('drainage_subzone', subzoneVal);
    if (idDirectoryVal) setValue('idDirectory', idDirectoryVal);
    if (specIdVal) setValue('spec_id', specIdVal);
    if (mgmtUnitVal) setValue('management_units_id', mgmtUnitVal);
    if (execUnitVal) setValue('execution_units_id', execUnitVal);

  }, [initialValues, setValue, formSchema, normalizedOptions.catchmentZones]);



  const filteredCatchmentZones = useMemo(() => {
    const allZones = normalizedOptions.catchmentZones;
    if (!selectedAreaCode) return [];
    return allZones.filter(z => z.area_code === selectedAreaCode);
  }, [normalizedOptions.catchmentZones, selectedAreaCode]);

  const filteredDrainageSubzones = useMemo(() => {
    const allSubzones = normalizedOptions.drainageSubzones;
    if (!selectedCatchmentZone) return [];
    return allSubzones.filter(sz => sz.catchment_zone === selectedCatchmentZone);
  }, [normalizedOptions.drainageSubzones, selectedCatchmentZone]);

  // Resolve boundary geojson based on the smallest selected division
  const boundaryGeoJson = useMemo(() => {
    if (selectedSubzoneId) {
      const subzone = normalizedOptions.drainageSubzones.find(sz => sz.id === selectedSubzoneId);
      if (subzone?.boundary_geojson) return subzone.boundary_geojson;
    }
    if (selectedCatchmentZone) {
      const catchment = normalizedOptions.catchmentZones.find(cz => cz.id === selectedCatchmentZone);
      if (catchment?.boundary_geojson) return catchment.boundary_geojson;
    }
    if (selectedAreaCode) {
      const area = normalizedOptions.regions.find(r => r.id === selectedAreaCode);
      if (area?.geo_json) return area.geo_json;
    }
    return null;
  }, [
    selectedSubzoneId,
    selectedCatchmentZone,
    selectedAreaCode,
    normalizedOptions.drainageSubzones,
    normalizedOptions.catchmentZones,
    normalizedOptions.regions
  ]);

  // Reset catchment_zone and drainage_subzone if area_code is cleared or doesn't match
  useEffect(() => {
    if (isMappingMode) return;
    if (!dirtyFields.area_code) return; // Only reset when manually changed by user
    if (!selectedAreaCode) {
      setValue('catchment_zone', '');
      setValue('drainage_subzone', '');
      return;
    }
    const isMatched = filteredCatchmentZones.some(z => z.id === selectedCatchmentZone);
    if (!isMatched && selectedCatchmentZone) {
      setValue('catchment_zone', '');
    }
  }, [selectedAreaCode, selectedCatchmentZone, filteredCatchmentZones, setValue, isMappingMode, selectedSubzoneId, dirtyFields.area_code]);

  // Reset drainage_subzone if catchment_zone is cleared or doesn't match
  useEffect(() => {
    if (isMappingMode) return;
    if (!dirtyFields.catchment_zone) return; // Only reset when manually changed by user
    if (!selectedCatchmentZone) {
      setValue('drainage_subzone', '');
      return;
    }
    const isMatched = filteredDrainageSubzones.some(sz => sz.id === selectedSubzoneId);
    if (!isMatched && selectedSubzoneId) {
      setValue('drainage_subzone', '');
    }
  }, [selectedCatchmentZone, selectedSubzoneId, filteredDrainageSubzones, setValue, isMappingMode, dirtyFields.catchment_zone]);



  const selectedDirectoryId = watch('idDirectory');
  const selectedSpecId = watch('spec_id');

  const currentInfraType = useMemo<InfrastructureTypeCode>(() => {
    if (infrastructureType) return infrastructureType;
    const selectedDirectory = normalizedOptions.directories.find(d => d.id === selectedDirectoryId);
    if (selectedDirectory?.infrastructure_type) return selectedDirectory.infrastructure_type;
    return selectedDirectory?.name?.includes('[Cấp nước]') ? 'WATER_SUPPLY' : 'DRAINAGE';
  }, [infrastructureType, selectedDirectoryId, normalizedOptions.directories]);

  const isWaterSupply = useMemo(() => currentInfraType === 'WATER_SUPPLY', [currentInfraType]);

  useEffect(() => {
    if (appMode !== 'drainage' || editingAssetId) {
      setExistingAssets([]);
      return;
    }
    if (!selectedAreaCode) {
      setExistingAssets([]);
      return;
    }
    let active = true;

    if (isWaterSupply) {
      waterSupplyGisApi.getAssets({
        id_area: selectedAreaCode,
      }).then((res) => {
        if (!active) return;
        const mapped = (res?.data || []).map((asset: any) => {
          const spec = asset.properties || {};
          const map_style = {
            line_color: spec.line_color || '#1e88e5',
            line_width: spec.line_width || 2,
            default_2d: spec.default_2d,
          };
          return {
            id: asset.id || asset.gis_id || asset.frappe_name || asset.name,
            geometry: asset.geometry,
            asset_name: asset.asset_name || asset.nameObject,
            asset_code: asset.asset_code,
            asset_subtype: asset.asset_subtype,
            map_style,
            propertiesGeojson: {
              stroke: map_style.line_color,
              strokeWidth: String(map_style.line_width),
              strokeOpacity: 1,
              fill: spec.polygon_fill_color || '#1e88e5',
              fillOpacity: spec.polygon_fill_opacity || 0.3
            },
            image2D: map_style.default_2d || asset.image2D,
          };
        });
        setExistingAssets(mapped);
      }).catch((err) => console.error("Failed to fetch existing water supply assets:", err));
    } else {
      drainageMapStyleApi.getAssets({
        area: selectedAreaCode,
      }).then((assets) => {
        if (!active) return;
        const mapped = (assets || []).map((asset: any) => ({
          id: asset.gis_id || asset.frappe_name || asset.name,
          geometry: asset.geometry,
          asset_name: asset.asset_name,
          asset_code: asset.asset_code,
          asset_subtype: asset.asset_subtype,
          map_style: asset.map_style,
          propertiesGeojson: asset.propertiesGeojson,
          image2D: asset.map_style?.default_2d || asset.image2D,
        }));
        setExistingAssets(mapped);
      }).catch((err) => console.error("Failed to fetch existing drainage assets:", err));
    }

    return () => { active = false; };
  }, [appMode, selectedAreaCode, editingAssetId, isWaterSupply]);

  const selectedAssetSubtype = useMemo(() => (
    resolveDrainageAssetSubtype(normalizedOptions.directories, selectedDirectoryId, isWaterSupply)
  ), [normalizedOptions.directories, selectedDirectoryId, isWaterSupply]);

  const activeGeometryType = useMemo(() => {
    if (appMode !== 'drainage') return 'Point' as const;
    // Khi chưa chọn directory (form mới mở), ưu tiên dùng type từ initialGeometry
    // để LocationPickerMap khởi tạo camera đúng vị trí ngay từ đầu
    if (!selectedDirectoryId && initialGeometry?.type) {
      const t = initialGeometry.type;
      if (t === 'Point' || t === 'LineString' || t === 'Polygon') {
        return t as 'Point' | 'LineString' | 'Polygon';
      }
    }
    return getDrainageGeometryType(selectedAssetSubtype);
  }, [appMode, selectedAssetSubtype, initialGeometry, selectedDirectoryId]);

  const availableDrainageSpecs = useMemo(() => {
    const source = normalizedOptions.assetSpecs.length > 0
      ? normalizedOptions.assetSpecs
      : (specsMap[currentInfraType] || []);

    const activeSpecs = source.filter((spec: any) =>
      spec.is_active === undefined || Number(spec.is_active) === 1
    );
    // Chỉ hiện thông số kỹ thuật đúng loại tài sản (asset_subtype) của lớp đang chọn —
    // không fallback sang spec của loại khác để tránh gán nhầm thông số không liên quan.
    return activeSpecs.filter((spec: any) =>
      spec?.asset_subtype === selectedAssetSubtype
    );
  }, [specsMap, normalizedOptions.assetSpecs, selectedAssetSubtype, currentInfraType]);

  const selectedDrainageSpec = useMemo(() => (
    availableDrainageSpecs.find((spec) => String(spec.name) === String(selectedSpecId)) || availableDrainageSpecs[0] || null
  ), [availableDrainageSpecs, selectedSpecId]);

  useEffect(() => {
    if (appMode !== 'drainage' || initialValues || isMappingMode) return;
    // Chỉ reset về rỗng khi geometry hiện tại KHÔNG đúng loại — nếu không, mỗi
    // lần effect này chạy lại (re-render do state khác đổi) sẽ xóa mất tuyến/
    // vùng người dùng vừa vẽ xong (vd: mương thoát nước dạng LineString).
    if (activeGeometryType === 'Point') {
      setLocation((current: any) => current?.type === 'Point' ? current : { type: 'Point', coordinates: DEFAULT_LOCATION });
    } else if (activeGeometryType === 'LineString') {
      setLocation((current: any) => current?.type === 'LineString' ? current : { type: 'LineString', coordinates: [] });
    } else {
      setLocation((current: any) => current?.type === 'Polygon' ? current : { type: 'Polygon', coordinates: [[]] });
    }
  }, [activeGeometryType, appMode, initialValues, isMappingMode]);

  // Fetch local schema when user selects a new directory in the form
  useEffect(() => {
    if (initialValues) return;

    const fetchFormSchema = async () => {
      try {
        const dirToFetch = selectedDirectoryId !== undefined ? selectedDirectoryId : (filters.idDirectories?.[0] || normalizedOptions.directories[0]?.id || "");
        if (!dirToFetch) return;
        const selectedDirectory = normalizedOptions.directories.find(d => d.id === dirToFetch);
        // Ưu tiên infrastructureType truyền vào tường minh (đúng cho cả 4 loại) —
        // chỉ dùng heuristic đoán theo tên/loại thư mục khi không có prop này
        // (tương thích ngược với các call site cũ chưa truyền infrastructureType).
        const resolvedInfraType: InfrastructureTypeCode = infrastructureType
          ?? (selectedDirectory?.infrastructure_type === 'WATER_SUPPLY' || selectedDirectory?.name?.includes('[Cấp nước]')
            ? 'WATER_SUPPLY'
            : 'DRAINAGE');

        const schema = await undergroundApi.getSchema(dirToFetch, resolvedInfraType);
        setFormSchema(schema);
      } catch (err) {
        console.error("Failed to fetch dynamic schema for form", err);
      }
    };

    fetchFormSchema();
  }, [selectedDirectoryId, filters.idDirectories, initialValues, normalizedOptions.directories, infrastructureType]);

  // Auto-fill context fields
  useEffect(() => {
    if (initialValues) return;
    if (filters.projectId) setValue('projectId', filters.projectId as any);
    if (filters.roadId) setValue('roadId', filters.roadId as any);
    if (filters.area_code) setValue('area_code', filters.area_code as any);
    
    if (filters.idDirectories && filters.idDirectories.length > 0) {
      const match = normalizedOptions.directories.find((d: any) => d.id === filters.idDirectories![0]);
      if (match) {
        setValue('idDirectory', filters.idDirectories[0] as any);
      } else if (normalizedOptions.directories[0]?.id) {
        setValue('idDirectory', normalizedOptions.directories[0].id as any);
      }
    } else if (appMode === 'drainage' && normalizedOptions.directories[0]?.id) {
      setValue('idDirectory', normalizedOptions.directories[0].id as any);
    }
  }, [filters, setValue, initialValues, appMode, normalizedOptions.directories]);

  useEffect(() => {
    if (appMode !== 'drainage' || isMappingMode) return;
    setValue('asset_subtype', selectedAssetSubtype);
  }, [appMode, isMappingMode, selectedAssetSubtype, setValue]);

  useEffect(() => {
    if (appMode !== 'drainage' || isMappingMode || initialValues) return;
    const firstSpec = availableDrainageSpecs[0];
    const hasCurrentSpec = availableDrainageSpecs.some((spec) => String(spec.name) === String(selectedSpecId));
    if (firstSpec && !hasCurrentSpec) {
      setValue('spec_id', firstSpec.name);
    }
  }, [appMode, availableDrainageSpecs, initialValues, isMappingMode, selectedSpecId, setValue]);

  useEffect(() => {
    if (appMode !== 'drainage' || !selectedDrainageSpec || isMappingMode) return;

    let props = { scale: 1.0, bearing: 0.0, elevation: 0.0 };
    if (selectedDrainageSpec.default_3d_properties) {
      try {
        const parsed = typeof selectedDrainageSpec.default_3d_properties === 'string'
          ? JSON.parse(selectedDrainageSpec.default_3d_properties)
          : selectedDrainageSpec.default_3d_properties;
        props = { ...props, ...parsed };
      } catch { /* keep defaults */ }
    }

    applyModelUrl(selectedDrainageSpec.default_model_3d_url, props.bearing, props.scale, props.elevation);
    setModel3D(p => ({ ...p, image2DUrl: selectedDrainageSpec.default_2d }));
  }, [appMode, selectedDrainageSpec, isMappingMode, applyModelUrl]);

  // Auto-fill 3D/2D defaults when user selects a species (LOAICAY - dynamic schema field)
  const selectedSpecies = watch('LOAICAY');
  useEffect(() => {
    if (!selectedSpecies || !speciesDetailMap[selectedSpecies] || isMappingMode) return;
    const species = speciesDetailMap[selectedSpecies];

    let props = { scale: 1.0, bearing: 0.0, elevation: 0.0 };
    if (species.default_3d_properties) {
      try {
        const parsed = typeof species.default_3d_properties === 'string'
          ? JSON.parse(species.default_3d_properties)
          : species.default_3d_properties;
        props = { ...props, ...parsed };
      } catch { /* keep defaults */ }
    }

    applyModelUrl(species.default_model_3d_url, props.bearing, props.scale, props.elevation);
    if (species.default_2d) setModel3D(p => ({ ...p, image2DUrl: species.default_2d }));
  }, [selectedSpecies, speciesDetailMap, isMappingMode, applyModelUrl]);

  // Auto-fill 3D/2D defaults when user selects a species via SPECIESID (context field from options)
  const selectedSpeciesId = watch('SPECIESID');
  useEffect(() => {
    if (!selectedSpeciesId || isMappingMode || normalizedOptions.species.length === 0) return;

    const species = normalizedOptions.species.find((s: any) => {
      const candidateId = s?.id ?? s?.name ?? s?.species_code;
      return candidateId !== undefined && String(candidateId) === String(selectedSpeciesId);
    });
    if (!species) return;

    let props = { scale: 1.0, bearing: 0.0, elevation: 0.0 };
    if (species.default_3d_properties) {
      try {
        const parsed = typeof species.default_3d_properties === 'string'
          ? JSON.parse(species.default_3d_properties)
          : species.default_3d_properties;
        props = { ...props, ...parsed };
      } catch { /* keep defaults */ }
    }

    applyModelUrl(species.default_model_3d_url, props.bearing, props.scale, props.elevation);
    if (species.default_2d) setModel3D(p => ({ ...p, image2DUrl: species.default_2d }));
  }, [selectedSpeciesId, normalizedOptions.species, isMappingMode, applyModelUrl]);

  // Wrap onSubmit to include 3D data and location
  const handleFormSubmit = (data: any) => {
    const object3D = {
      // Nếu người dùng upload file .glb riêng → truyền URL đó, ngược lại để null
      // Frappe sẽ biết dùng model mặc định (is_default = true) khi model_3d_file là null
      model_3d_file: isCustomUpload ? customModelUrl : null,
      is_default: !isCustomUpload,  // true = dùng model mặc định của Server B
      bearing: bearing3D,
      scale: scale3D,
      elevation: height3D,          // Server B dùng "elevation", không phải "height"
      source: "dthub",
      app_name: "urban-admin-web",
    };
    const geometry = location?.type
      ? location
      : {
          type: activeGeometryType,
          coordinates: activeGeometryType === 'Polygon' && Array.isArray(location?.[0]?.[0]) ? [location] : location,
        };

    // Enforce boundary restriction (warn only, do not block)
    if (boundaryGeoJson && !isGeometryInBoundary(geometry, boundaryGeoJson)) {
      toast.warning("Cảnh báo: Vị trí tài sản nằm ngoài ranh giới của khu vực/lưu vực/tiểu vùng đã chọn!");
    }

    onSubmit({
      ...data,
      asset_subtype: appMode === 'drainage' ? selectedAssetSubtype : data.asset_subtype,
      spec_id: appMode === 'drainage' ? data.spec_id : data.spec_id,
      drainage_spec: appMode === 'drainage' ? selectedDrainageSpec : undefined,
      propertiesGeojson: appMode === 'drainage'
        ? buildDrainagePropertiesGeojson(activeGeometryType, selectedDrainageSpec)
        : undefined,
      object3D,
      geometry,
    });
  };

  // Handle file upload: upload qua Frappe proxy → Server B S3
  // Frappe nhận file, chuyển tiếp lên Server B, trả về file_url trên S3
  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setModel3D(p => ({ ...p, isUploading: true }));
      try {
        const fileUrl = await uploadModelToS3(file, "urban-admin-web");
        setModel3D(p => ({ ...p, customModelUrl: fileUrl }));
      } catch (error) {
        console.error('Failed to upload .glb file to S3:', error);
        toast.error('Upload thất bại. Vui lòng thử lại.');
      } finally {
        setModel3D(p => ({ ...p, isUploading: false }));
      }
    }
  };

  // Handle location change from map drag
  const handleLocationChange = useCallback((newLoc: any) => {
    setLocation(newLoc);
  }, []);

  // Get the resolved model URL for the map
  const resolvedModelUrl = isCustomUpload ? customModelUrl : modelTemplate;

  // Biến kiểm tra variant để điều chỉnh layout
  const isDrawerVariant = variant === 'drawer';
  const isPageVariant = variant === 'page';

  if (!activeSchema) return <p className="animate-pulse text-text-muted">Loading Schema Metadata...</p>;

  return (
    <form id="tree-form" onSubmit={handleSubmit(handleFormSubmit)} style={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
      {/* Two-column layout: Form (left) + Map (right) - Drawer variant chỉ hiện form */}
      <Box
        sx={{
          display: 'flex',
          gap: 2.5,
          flex: 1,
          height: isPageVariant ? { xs: 'auto', md: 'calc(100vh - 110px)' } : '100%',
          minHeight: isPageVariant ? { xs: 'auto', md: '650px' } : 0,
          alignItems: 'stretch',
          flexDirection: isPageVariant ? { xs: 'column', md: 'row' } : 'column',
        }}
      >
        {/* TOP SECTION: Form Fields */}
        <Box
          sx={{
            flex: isPageVariant ? { xs: '1 1 auto', md: '0 0 38%' } : (isMappingMode || isDrawerVariant ? 1 : '0 0 50%'),
            width: isPageVariant ? { xs: '100%', md: '38%' } : '100%',
            minWidth: isDrawerVariant ? 'auto' : 320,
            maxWidth: isPageVariant ? { md: 540 } : 'none',
            minHeight: 0,
            display: 'flex',
            flexDirection: 'column',
          }}
        >
          <Paper
            elevation={0}
            sx={{
              flex: 1,
              border: '1px solid',
              borderColor: 'divider',
              borderRadius: 2,
              boxShadow: '0 1px 4px rgba(15, 23, 42, 0.05)',
              p: 3,
              bgcolor: 'background.paper',
              height: isPageVariant ? { xs: 'auto', md: '100%' } : ((isMappingMode || isDrawerVariant) ? 'auto' : '100%'),
              minHeight: 0,
              overflowY: isPageVariant ? { xs: 'visible', md: 'auto' } : 'auto',
              
              // Tùy chỉnh thanh scrollbar cho nhỏ gọn và đẹp mắt hơn (tùy chọn)
              '&::-webkit-scrollbar': { width: '6px' },
              '&::-webkit-scrollbar-track': { background: '#f1f1f1', borderRadius: '4px' },
              '&::-webkit-scrollbar-thumb': { background: '#c1c1c1', borderRadius: '4px' },
              '&::-webkit-scrollbar-thumb:hover': { background: '#a8a8a8' },
            }}
          >
            {isPageVariant && (
              <Box sx={{ pb: 1, mb: 1, display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 1 }}>
                <Typography variant="subtitle1" fontWeight="bold" color="text.primary">
                  Thông tin tài sản
                </Typography>
                <Box display="flex" gap={1}>
                  <Button variant="outlined" size="small" onClick={onCancel} disabled={readOnly} sx={{ textTransform: 'none', fontWeight: 600 }}>
                    Hủy
                  </Button>
                  {!readOnly && (
                    <Button
                      type="submit"
                      variant="contained"
                      size="small"
                      disabled={isSubmitting}
                      startIcon={isSubmitting ? <CircularProgress size={14} color="inherit" /> : null}
                      sx={{ textTransform: 'none', fontWeight: 600 }}
                    >
                      {isSubmitting
                        ? (initialValues?.length ? 'Đang cập nhật...' : 'Đang lưu...')
                        : (initialValues?.length ? 'Cập nhật' : 'Lưu tài sản')}
                    </Button>
                  )}
                </Box>
              </Box>
            )}
            {!isMappingMode && (
              <Tabs
                value={tabIndex}
                onChange={(_, v) => setTabIndex(v)}
                variant="fullWidth"
                sx={{
                  mb: 2,
                  '& .MuiTab-root': { textTransform: 'none', fontWeight: 600, minHeight: 42 },
                }}
              >
                <Tab label={appMode === 'drainage' ? 'Thông tin' : 'Thông tin cây'} />
                <Tab label="Mô hình 3D" />

              </Tabs>)}

            {/* TAB 1: 2D Settings */}
            <TabPanel value={isMappingMode ? 0 : tabIndex} index={0}>
              <div className={isPageVariant ? "grid grid-cols-1 sm:grid-cols-2 gap-4" : (isMappingMode ? "grid grid-cols-2 gap-4" : "grid grid-cols-1 gap-3")}>

                {deduplicatedFields
                  .filter((field: any) => !HIDDEN_FIELDS.has(field.name))
                  .filter((field: any) => {
                    // Lưu vực/Tiểu vùng là khái niệm lưu vực thoát nước mưa, không áp dụng cho mạng cấp nước
                    if (!isWaterSupply) return true;
                    const lower = field.name.toLowerCase();
                    return lower !== 'catchment_zone' && lower !== 'drainage_subzone';
                  })
                  .filter((field: any) => {
                    if (!isMappingMode) return true;
                    return !ALL_CONTEXT_FIELD_NAMES.has(field.name) && !ALL_CONTEXT_FIELD_NAMES.has(field.codeProperties);
                  })
                  .map((field: any) => {
                    if (isMappingMode && geoJsonProperties) {
                      return (
                        <Controller
                          key={field.name}
                          name={field.name}
                          control={control}
                          defaultValue=""
                          render={({ field: cf }) => (
                            <TextField {...cf} size="small" select label={field.label} fullWidth
                              InputLabelProps={{ shrink: true }}>
                              <MenuItem value=""><em>-- Bỏ qua (Dùng mặc định) --</em></MenuItem>
                              {geoJsonProperties.map(k => (
                                <MenuItem key={k} value={k}>Trường: <b>{k}</b></MenuItem>
                              ))}
                            </TextField>
                          )}
                        />
                      );
                    }

                    const ctxConfig = CONTEXT_FIELDS[field.name.toLowerCase()];
                    if (ctxConfig) {
                      let items = normalizedOptions[ctxConfig.optionsKey as keyof typeof normalizedOptions] || [];
                      if (field.name.toLowerCase() === 'catchment_zone') {
                        items = filteredCatchmentZones;
                      } else if (field.name.toLowerCase() === 'drainage_subzone') {
                        items = filteredDrainageSubzones;
                      }
                      // Khu vực/lưu vực/tiểu lưu vực đã lưu có thể không còn khớp danh sách hiện tại
                      // (đã đổi mã, bị ngừng dùng...) — vẫn hiện giá trị đã lưu thay vì để trống,
                      // tránh hiểu nhầm là "mất dữ liệu".
                      if (
                        ['area_code', 'catchment_zone', 'drainage_subzone'].includes(field.name.toLowerCase()) &&
                        field.value &&
                        !items.some((i: any) => String(i.id) === String(field.value))
                      ) {
                        items = [...items, { id: field.value, name: `${field.value} (không có trong danh mục hiện tại)` }];
                      }
                      let disabled = readOnly || !!(ctxConfig.disableOnEdit && initialValues?.length);
                      if (field.name.toLowerCase() === 'catchment_zone') {
                        disabled = disabled || !selectedAreaCode;
                      } else if (field.name.toLowerCase() === 'drainage_subzone') {
                        disabled = disabled || !selectedCatchmentZone;
                      }

                    // Render iddirectory + spec_id (Thông số kỹ thuật) ngay bên dưới cho drainage mode
                      if (field.name.toLowerCase() === 'iddirectory' && appMode === 'drainage' && !isMappingMode) {
                        // Trong edit mode, ưu tiên giá trị từ initialValues (field.value)
                        const idDirDefault = field.value || filters[field.name as keyof typeof filters] || "";
                        const specIdDefault = initialValues?.find((f: any) => f.name === 'spec_id')?.value || "";
                        return (
                          <React.Fragment key={field.name}>
                            <Controller name={field.name} control={control}
                              defaultValue={idDirDefault}
                              render={({ field: cf }) => (
                                <TextField {...cf} size="small" select label={field.label} fullWidth
                                  InputLabelProps={{ shrink: true }} disabled={disabled}
                                  error={!!errors[field.name]}
                                  helperText={errors[field.name] ? (errors[field.name] as any).message : ''}>
                                  <MenuItem value=""><em>-- Không chọn --</em></MenuItem>
                                  {items.map(i => <MenuItem key={i.id} value={i.id}>{i.name}</MenuItem>)}
                                </TextField>
                              )}
                            />
                            <Controller
                              name="spec_id"
                              control={control}
                              defaultValue={specIdDefault}
                              render={({ field: cf }) => (
                                <TextField
                                  {...cf}
                                  size="small"
                                  select
                                  label="Thông số kỹ thuật"
                                  fullWidth
                                  InputLabelProps={{ shrink: true }}
                                  disabled={readOnly || availableDrainageSpecs.length === 0}
                                  helperText={
                                    availableDrainageSpecs.length === 0
                                      ? currentInfraType === 'WATER_SUPPLY'
                                        ? 'Chưa có Water Supply Asset Spec trong hệ thống'
                                        : currentInfraType === 'ELECTRIC_CABLE'
                                        ? 'Chưa có Electric Cable Asset Spec trong hệ thống'
                                        : currentInfraType === 'TELECOM_CABLE'
                                        ? 'Chưa có Telecom Cable Asset Spec trong hệ thống'
                                        : 'Chưa có Drainage Asset Spec trong hệ thống'
                                      : ''
                                  }
                                >
                                  {availableDrainageSpecs.length === 0 && (
                                    <MenuItem value=""><em>-- Không có thông số --</em></MenuItem>
                                  )}
                                  {availableDrainageSpecs.map((spec) => (
                                    <MenuItem key={spec.name} value={spec.name}>
                                      {spec.spec_name || spec.spec_code || spec.name}
                                    </MenuItem>
                                  ))}
                                </TextField>
                              )}
                            />
                          </React.Fragment>
                        );
                      }

                      return (
                        <Controller key={field.name} name={field.name} control={control}
                          defaultValue={field.value || filters[field.name as keyof typeof filters] || ""}
                          render={({ field: cf }) => (
                            <TextField
                              {...cf}
                              size="small"
                              select
                              label={field.label}
                              fullWidth
                              InputLabelProps={{ shrink: true }}
                              disabled={disabled}
                              error={!!errors[field.name]}
                              helperText={errors[field.name] ? (errors[field.name] as any).message : ''}
                              onChange={(e) => {
                                cf.onChange(e);
                                if (field.name.toLowerCase() === 'area_code') {
                                  setValue('catchment_zone', '');
                                  setValue('drainage_subzone', '');
                                } else if (field.name.toLowerCase() === 'catchment_zone') {
                                  setValue('drainage_subzone', '');
                                }
                              }}
                            >
                              <MenuItem value=""><em>-- Không chọn --</em></MenuItem>
                              {items.map(i => <MenuItem key={i.id} value={i.id}>{i.name}</MenuItem>)}
                            </TextField>
                          )}
                        />
                      );
                    }

                    const fieldCode = field.codeProperties || field.name;
                    const dynConfig = DYNAMIC_SELECT_FIELDS[fieldCode];
                    if (dynConfig && !isMappingMode) {
                      const propData = normalizedOptions[dynConfig.fetchKey as keyof typeof normalizedOptions] || [];
                      const items = propData.length > 0
                        ? propData.map((s: any) => ({ value: s.name, label: s.name }))
                        : (dynamicSelectOptions[dynConfig.fetchKey] || []);
                      return (
                        <Controller key={field.name} name={field.name} control={control}
                          defaultValue={field.value || ""}
                          render={({ field: cf }) => (
                            <TextField {...cf} size="small" select label={field.label} fullWidth
                              InputLabelProps={{ shrink: true }} disabled={readOnly}
                              error={!!errors[field.name]}
                              helperText={errors[field.name] ? (errors[field.name] as any).message : ''}>
                              <MenuItem value=""><em>-- Chọn {field.label} --</em></MenuItem>
                              {items.map(o => <MenuItem key={o.value} value={o.value}>{o.label}</MenuItem>)}
                            </TextField>
                          )}
                        />
                      );
                    }

                    if (field.name.toUpperCase() === 'NAMXAYDUNG' && !isMappingMode) {
                      const currentYear = new Date().getFullYear();
                      const startYear = 1970;
                      const years = Array.from(
                        { length: currentYear + 2 - startYear + 1 },
                        (_, i) => String(currentYear + 2 - i)
                      );
                      const defaultValue = field.value || String(currentYear);
                      return (
                        <Controller
                          key={field.name}
                          name={field.name}
                          control={control}
                          defaultValue={defaultValue}
                          render={({ field: cf }) => (
                            <TextField
                              {...cf}
                              size="small"
                              select
                              label={field.label}
                              fullWidth
                              InputLabelProps={{ shrink: true }}
                              disabled={readOnly}
                              error={!!errors[field.name]}
                              helperText={errors[field.name] ? (errors[field.name] as any).message : ''}
                            >
                              <MenuItem value=""><em>-- Chọn năm xây dựng --</em></MenuItem>
                              {years.map(y => <MenuItem key={y} value={y}>{y}</MenuItem>)}
                            </TextField>
                          )}
                        />
                      );
                    }

                    // Dùng Controller thay register để defaultValue từ field.value được áp dụng đúng khi edit
                    return (
                      <Controller
                        key={field.name}
                        name={field.name}
                        control={control}
                        defaultValue={field.value ?? (field.type === 'number' ? '' : '')}
                        render={({ field: cf }) => (
                          <TextField
                            {...cf}
                            size="small"
                            label={field.label}
                            type={field.type === 'number' ? 'number' : 'text'}
                            fullWidth
                            InputLabelProps={{ shrink: true }}
                            disabled={readOnly}
                            error={!!errors[field.name]}
                            helperText={errors[field.name] ? (errors[field.name] as any).message : ''}
                          />
                        )}
                      />
                    );
                  })}

                {errors.projectId && (errors.projectId as any).message?.includes('At least one context') && (
                  <div className="p-2 bg-red-50 text-red-600 border border-red-200 rounded text-sm col-span-1 sm:col-span-2">
                    {(errors.projectId as any).message}
                  </div>
                )}
              </div>
            </TabPanel>

            {/* TAB 2: 3D Settings */}
            {!isMappingMode && (
              <TabPanel value={tabIndex} index={1}>
                <div className={isPageVariant ? "grid grid-cols-1 sm:grid-cols-2 gap-4" : "grid grid-cols-1 gap-3"}>
                  {/* 3D Model Template Select */}
                  <div className={isPageVariant ? "col-span-1 sm:col-span-2" : ""}>
                    <TextField
                      size="small"
                      select
                      label="Mô hình 3D"
                      fullWidth
                      value={isCustomUpload ? 'custom' : modelTemplate}
                      onChange={(e) => {
                        const val = e.target.value;
                        if (val === 'custom') {
                          setModel3D(p => ({ ...p, isCustomUpload: true, modelTemplate: 'custom' }));
                        } else {
                          setModel3D(p => ({ ...p, isCustomUpload: false, modelTemplate: val, customModelUrl: '' }));
                        }
                      }}
                      InputLabelProps={{ shrink: true }}
                      disabled={readOnly}
                    >
                      {DEFAULT_3D_MODELS.map(m => (
                        <MenuItem key={m.id} value={m.url}>{m.name}</MenuItem>
                      ))}
                      <MenuItem value="custom"><em>Tải mô hình lên (.glb)</em></MenuItem>
                    </TextField>
                  </div>

                  {/* Custom glb Upload */}
                  {isCustomUpload && !readOnly && (
                    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }} className={isPageVariant ? "col-span-1 sm:col-span-2" : ""}>
                      <Button
                        variant="outlined"
                        component="label"
                        disabled={isUploading}
                        startIcon={isUploading ? <CircularProgress size={16} /> : null}
                        fullWidth
                      >
                        {isUploading ? 'Uploading...' : 'Choose .glb File'}
                        <input
                          type="file"
                          accept=".glb,.gltf"
                          hidden
                          onChange={handleFileUpload}
                          disabled={isUploading}
                        />
                      </Button>
                      {customModelUrl && (
                        <Typography variant="caption" color="success.main" sx={{ wordBreak: 'break-all' }}>
                          ✓ {customModelUrl}
                        </Typography>
                      )}
                    </Box>
                  )}

                  {/* Bearing / Scale / Height — config-driven */}
                  {MODEL_3D_FIELDS.map(f => (
                    <TextField
                      key={f.key}
                      size="small"
                      label={f.label}
                      type="number"
                      fullWidth
                      value={model3DState[f.key].value}
                      onChange={(e) => model3DState[f.key].set(Number(e.target.value))}
                      InputLabelProps={{ shrink: true }}
                      inputProps={{ min: f.min, max: f.max, step: f.step }}
                      helperText={f.helper}
                      disabled={readOnly}
                    />
                  ))}

                  {/* 3D Preview Info */}
                  <Box sx={{ p: 2, bgcolor: '#e3f2fd', borderRadius: 1 }} className={isPageVariant ? "col-span-1 sm:col-span-2" : ""}>
                    <Typography variant="caption" component="div" color="primary" fontWeight={600}>
                      Model: {isCustomUpload ? 'Custom' : DEFAULT_3D_MODELS.find(m => m.url === modelTemplate)?.name || 'Default'}
                    </Typography>
                    <Typography variant="caption" component="div" color="text.secondary">
                      {bearing3D}° | {scale3D}x | {height3D}m
                    </Typography>
                  </Box>
                </div>
              </TabPanel>)}
          </Paper>
        </Box>

        {/* BOTTOM SECTION: Map (Primary Focus) - Chỉ hiển thị khi không phải drawer variant */}
        {!isMappingMode && !isDrawerVariant && (
          <Box
            sx={{
              flex: isPageVariant ? { xs: '1 1 auto', md: 1 } : 1,
              width: '100%',
              minWidth: 0,
              position: 'relative',
              display: 'flex',
              flexDirection: 'column',
              minHeight: 0,
              zIndex: 5,
            }}
          >
            <Paper
              elevation={0}
              sx={{
                flex: 1,
                border: '1px solid',
                borderColor: 'divider',
                borderRadius: 2,
                boxShadow: '0 1px 4px rgba(15, 23, 42, 0.05)',
                p: 0,
                overflow: 'hidden',
                display: 'flex',
                flexDirection: 'column',
                bgcolor: 'background.paper',
                height: isPageVariant ? { xs: '500px', md: '100%' } : '100%',
              }}
            >
              {isPageVariant && (
                <Box sx={{ p: 2, pb: 1, borderBottom: '1px solid', borderColor: 'divider' }}>
                  <Typography variant="subtitle1" fontWeight="bold" color="text.primary">
                    Ranh giới & Vị trí tài sản trên bản đồ
                  </Typography>
                  <Typography variant="caption" color="text.secondary">
                    Chọn vị trí hoặc vẽ hình học của tài sản trên bản đồ
                  </Typography>
                </Box>
              )}
              <Box
                sx={{
                  position: 'relative',
                  width: '100%',
                  height: '100%',
                  flex: 1,
                  minHeight: 0,
                  overflow: 'hidden',
                }}
              >
                <LocationPickerMap
                  location={location}
                  onLocationChange={readOnly ? undefined : handleLocationChange}
                  activeTabIdx={tabIndex}
                  modelUrl={resolvedModelUrl}
                  bearing={bearing3D}
                  scale={scale3D}
                  height={height3D}
                  defaultLocation={systemDefaultLocation}
                  image2DUrl={image2DUrl}
                  geometryType={activeGeometryType}
                  style={appMode === 'drainage' ? selectedDrainageSpec : undefined}
                  boundaryGeoJson={boundaryGeoJson}
                  existingAssets={existingAssets}
                  editingAssetId={editingAssetId}
                />
              </Box>
            </Paper>
          </Box>
        )}
      </Box>


    </form>
  );
}
