import React, { useEffect, useMemo, useState, useCallback } from 'react';
import { useForm, Controller } from 'react-hook-form';
import { z } from 'zod';
import { zodResolver } from '@hookform/resolvers/zod';
import { useTreeStore } from '../lib/store/TreeContext';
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
import { api } from '../lib/services/api';
import { speciesApi, unitApi, routeApi } from '../lib/services/greenTreeApi';
import { DEFAULT_3D_MODELS, DEFAULT_OBJECT_3D } from '../lib/mocks/treeMock';

// ============================================================
// FIELD CONFIGURATION — Sửa ở đây khi cần thêm/bớt field
// ============================================================

/** Fields ẩn khỏi form (đã được map sang context fields riêng) */
const HIDDEN_FIELDS = new Set([
  'IDPROJECT', 'IDROAD', 'IDREGION', 'IDAREA', 'IDDIRECTORY',
]);

/**
 * Context fields: render dạng Select với data từ options prop.
 * Key = field.name (lowercase) → optionsKey tương ứng trong DynamicFormProps.options
 * disableOnEdit: true = field bị disabled khi ở chế độ Edit
 */
const CONTEXT_FIELDS: Record<string, { optionsKey: string; disableOnEdit?: boolean }> = {
  projectid:          { optionsKey: 'projects' },
  roadid:             { optionsKey: 'roads' },
  area_code:          { optionsKey: 'regions' },
  iddirectory:        { optionsKey: 'directories', disableOnEdit: true },
  speciesid:          { optionsKey: 'species' },
  managementunitsid:  { optionsKey: 'managementUnits' },
  executionunitsid:   { optionsKey: 'executionUnits' },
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
  // TUYENDUONG: { fetchKey: 'routes',           label: 'Tuyến đường' },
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
  IDPROJECT:    'projectId',
  IDROAD:       'roadId',
  IDREGION:     'area_code',
  IDAREA:       'area_code',
  IDDIRECTORY:  'idDirectory',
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
    managementUnits?: any[];
    executionUnits?: any[];
  };
  initialValues?: any[];
  initialObject3D?: {
    modelUrl?: string;
    bearing?: number;
    scale?: number;
    height?: number;
  };
  initialGeometry?: {
    type: string;
    coordinates: [number, number];
  };
  isMappingMode?: boolean;
  geoJsonProperties?: string[];
  /** Khi true, tất cả các field sẽ bị disable (view-only mode) */
  readOnly?: boolean;
  /** Variant hiển thị: 'dialog' (mặc định, có map) hoặc 'drawer' (không có map, compact) */
  variant?: 'dialog' | 'drawer';
}

const DEFAULT_LOCATION: [number, number] = [108.2068, 16.0471];

function TabPanel({ children, value, index }: { children: React.ReactNode; value: number; index: number }) {
  return (
    <div role="tabpanel" hidden={value !== index} style={{ paddingTop: 16 }}>
      {value === index && children}
    </div>
  );
}

export default function DynamicForm({ onSubmit, options, initialValues, initialObject3D, initialGeometry, isMappingMode, geoJsonProperties, readOnly = false, variant = 'dialog' }: DynamicFormProps) {
  const { filters, schemaMetadata } = useTreeStore();
  const [formSchema, setFormSchema] = useState<any>(null);
  const [tabIndex, setTabIndex] = useState(0);

  // Location state for map
  const [location, setLocation] = useState<[number, number]>(
    initialGeometry?.coordinates || DEFAULT_LOCATION
  );

  // 3D model state
  const [modelTemplate, setModelTemplate] = useState<string>(
    initialObject3D?.modelUrl || DEFAULT_OBJECT_3D.modelUrl
  );
  const [image2DUrl, setImage2DUrl] = useState<string | undefined>(undefined);
  const [customModelUrl, setCustomModelUrl] = useState<string>('');
  const [isCustomUpload, setIsCustomUpload] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [bearing3D, setBearing3D] = useState<number>(initialObject3D?.bearing ?? DEFAULT_OBJECT_3D.bearing);
  const [scale3D, setScale3D] = useState<number>(initialObject3D?.scale ?? DEFAULT_OBJECT_3D.scale);
  const [height3D, setHeight3D] = useState<number>(initialObject3D?.height ?? DEFAULT_OBJECT_3D.height);

  // 3D state setters map — dùng cho config-driven render
  const model3DState: Record<string, { value: number; set: (v: number) => void }> = {
    bearing: { value: bearing3D, set: setBearing3D },
    scale:   { value: scale3D,   set: setScale3D },
    height:  { value: height3D,  set: setHeight3D },
  };

  /** Áp dụng model URL vào state — tập trung logic chung cho initialObject3D và species auto-fill */
  const applyModelUrl = useCallback((url: string | undefined, bearing: number, scale: number, elevation: number) => {
    if (url) {
      const isKnown = DEFAULT_3D_MODELS.some(m => m.url === url);
      if (isKnown) {
        setModelTemplate(url);
        setIsCustomUpload(false);
        setCustomModelUrl('');
      } else {
        setIsCustomUpload(true);
        setCustomModelUrl(url);
        setModelTemplate('custom');
      }
    }
    setBearing3D(bearing);
    setScale3D(scale);
    setHeight3D(elevation);
  }, []);

  // Dropdown options for dynamic fields (LOAICAY, DONVIQUANLY, DONVIVANHANH, TUYENDUONG)
  const [dynamicSelectOptions, setDynamicSelectOptions] = useState<Record<string, { value: string; label: string }[]>>({});
  // Species detail map for auto-filling 3D/2D defaults when user selects a tree species
  const [speciesDetailMap, setSpeciesDetailMap] = useState<Record<string, { default_model_3d_url?: string; default_3d_properties?: string; default_2d?: string }>>({});

  useEffect(() => {
    const fetchDynamicOptions = async () => {
      try {
        const [speciesList, unitsList, routesList] = await Promise.all([
          speciesApi.list({ fields: ['name', 'species_code', 'species_name', 'default_model_3d_url', 'default_3d_properties', 'default_2d'], filters: { is_active: 1 }, limit_page_length: 0 }),
          unitApi.list({ fields: ['name', 'unit_code', 'unit_name', 'unit_type'], filters: { is_active: 1 }, limit_page_length: 0 }),
          routeApi.list({ fields: ['name', 'route_code', 'route_name'], filters: { is_active: 1 }, limit_page_length: 0 }),
        ]);

        const mgmtUnits = unitsList.filter((u: any) => ['Government Management Office', 'Management Unit'].includes(u.unit_type));
        const execUnits = unitsList.filter((u: any) => ['Execution Unit'].includes(u.unit_type));

        setDynamicSelectOptions({
          species: speciesList.map((s: any) => ({ value: s.species_name || s.species_code, label: s.species_name || s.species_code })),
          managementUnits: mgmtUnits.map((u: any) => ({ value: u.unit_name || u.unit_code, label: u.unit_name || u.unit_code })),
          executionUnits: execUnits.map((u: any) => ({ value: u.unit_name || u.unit_code, label: u.unit_name || u.unit_code })),
          routes: routesList.map((r: any) => ({ value: r.route_name || r.route_code, label: r.route_name || r.route_code })),
        });

        // Build species detail lookup for auto-filling 3D/2D when LOAICAY changes
        const detailMap: Record<string, any> = {};
        speciesList.forEach((s: any) => {
          const key = s.species_name || s.species_code;
          detailMap[key] = {
            default_model_3d_url: s.default_model_3d_url,
            default_3d_properties: s.default_3d_properties,
            default_2d: s.default_2d,
          };
        });
        setSpeciesDetailMap(detailMap);
      } catch (err) {
        console.error('Failed to fetch dynamic select options:', err);
      }
    };
    fetchDynamicOptions();
  }, []);

  // 1. If initialValues is provided (Edit mode), use it as the schema source
  useEffect(() => {
    if (initialValues && initialValues.length > 0) {
      setFormSchema({ fields: initialValues });
    }
  }, [initialValues]);

  // Initialize 3D fields from initialObject3D
  useEffect(() => {
    if (initialObject3D) {
      applyModelUrl(initialObject3D.modelUrl, initialObject3D.bearing ?? 0, initialObject3D.scale ?? 1, initialObject3D.height ?? 0);
    }
  }, [initialObject3D, applyModelUrl]);

  // Initialize location from initialGeometry
  useEffect(() => {
    if (initialGeometry?.coordinates) {
      setLocation(initialGeometry.coordinates);
    }
  }, [initialGeometry]);

  // 2. Define the active schema: prioritize local form changes, fallback to global
  const activeSchema = formSchema || schemaMetadata;

  const normalizedOptions = useMemo(() => ({
    projects: Array.isArray(options?.projects) ? options.projects : [],
    roads: Array.isArray(options?.roads) ? options.roads : [],
    regions: Array.isArray(options?.regions) ? options.regions : [],
    directories: Array.isArray(options?.directories) ? options.directories : [],
    species: Array.isArray(options?.species) ? options.species : [],
    managementUnits: Array.isArray(options?.managementUnits) ? options.managementUnits : [],
    executionUnits: Array.isArray(options?.executionUnits) ? options.executionUnits : [],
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

  const { register, handleSubmit, setValue, control, formState: { errors }, watch } = useForm<any>({
    resolver: zodResolver(dynamicSchema as any),
  });

  // Populate form values from initialValues (Edit mode)
  useEffect(() => {
    if (!initialValues?.length) return;
    initialValues.forEach((field: any) => {
      if (field.value === undefined || field.value === null) return;
      setValue(field.name, field.value);
      const alias = FIELD_TO_FORM_ALIAS[field.name];
      if (alias) setValue(alias, field.value);
    });
  }, [initialValues, setValue, formSchema]);

  const selectedDirectoryId = watch('idDirectory');

  // Fetch local schema when user selects a new directory in the form
  useEffect(() => {
    if (initialValues) return;

    const fetchFormSchema = async () => {
      try {
        const dirToFetch = selectedDirectoryId !== undefined ? selectedDirectoryId : (filters.idDirectories?.[0] || "");
        const schema = await api.getSchema(dirToFetch);
        setFormSchema(schema);
      } catch (err) {
        console.error("Failed to fetch dynamic schema for form", err);
      }
    };

    fetchFormSchema();
  }, [selectedDirectoryId, filters.idDirectories, initialValues]);

  // Auto-fill context fields
  useEffect(() => {
    if (initialValues) return;
    if (filters.projectId) setValue('projectId', filters.projectId as any);
    if (filters.roadId) setValue('roadId', filters.roadId as any);
    if (filters.area_code) setValue('area_code', filters.area_code as any);
    if (filters.idDirectories) setValue('idDirectory', filters.idDirectories[0] as any);
  }, [filters, setValue, initialValues]);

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
    if (species.default_2d) setImage2DUrl(species.default_2d);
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
    if (species.default_2d) setImage2DUrl(species.default_2d);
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
    const geometry = {
      type: "Point",
      coordinates: location,
    };
    onSubmit({ ...data, object3D, geometry });
  };

  // Handle file upload: upload qua Frappe proxy → Server B S3
  // Frappe nhận file, chuyển tiếp lên Server B, trả về file_url trên S3
  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setIsUploading(true);
      try {
        const fileUrl = await api.uploadModelToS3(file, "urban-admin-web");
        setCustomModelUrl(fileUrl);
      } catch (error) {
        console.error('Failed to upload .glb file to S3:', error);
        alert('Upload thất bại. Vui lòng thử lại.');
      } finally {
        setIsUploading(false);
      }
    }
  };

  // Handle location change from map drag
  const handleLocationChange = useCallback((newLoc: [number, number]) => {
    setLocation(newLoc);
  }, []);

  // Get the resolved model URL for the map
  const resolvedModelUrl = isCustomUpload ? customModelUrl : modelTemplate;

  // Biến kiểm tra variant để điều chỉnh layout
  const isDrawerVariant = variant === 'drawer';

  if (!activeSchema) return <p className="animate-pulse text-text-muted">Loading Schema Metadata...</p>;

  return (
    <form id="tree-form" onSubmit={handleSubmit(handleFormSubmit)} style={{ height: '100%' }}>
      {/* Two-column layout: Form (left) + Map (right) - Drawer variant chỉ hiện form */}
      <Box sx={{ display: 'flex', gap: 3, height: '100%', minHeight: 0, alignItems: 'stretch', flexDirection: isMappingMode || isDrawerVariant ? 'column' : { xs: 'column', lg: 'row' } }}>

        {/* LEFT COLUMN: Form Fields */}
        <Box sx={{ flex: isMappingMode || isDrawerVariant ? 1 : '0 0 400px', minWidth: isDrawerVariant ? 'auto' : 320, minHeight: 0, display: 'flex' }}>
          <Paper 
            elevation={0} 
            sx={{ 
              flex: 1,
              border: '1px solid #e0e0e0', 
              borderRadius: 2, 
              p: 2,
              // Drawer variant: auto height, Dialog variant: fill available height
              height: isMappingMode || isDrawerVariant ? 'auto' : '100%', 
              minHeight: 0,
              overflowY: 'auto', // Tự động hiện thanh cuộn dọc khi nội dung quá dài
              
              // Tùy chỉnh thanh scrollbar cho nhỏ gọn và đẹp mắt hơn (tùy chọn)
              '&::-webkit-scrollbar': { width: '6px' },
              '&::-webkit-scrollbar-track': { background: '#f1f1f1', borderRadius: '4px' },
              '&::-webkit-scrollbar-thumb': { background: '#c1c1c1', borderRadius: '4px' },
              '&::-webkit-scrollbar-thumb:hover': { background: '#a8a8a8' },
            }}
          >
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
                <Tab label="Thông tin cây" />
                <Tab label="Mô hình 3D" />

              </Tabs>)}

            {/* TAB 1: 2D Settings */}
            <TabPanel value={isMappingMode ? 0 : tabIndex} index={0}>
              <div className={isMappingMode ? "grid grid-cols-2 gap-4" : "grid grid-cols-1 gap-3"}>
                {activeSchema.fields
                  .filter((field: any) => !HIDDEN_FIELDS.has(field.name))
                  .filter((field: any) => {
                    if (!isMappingMode) return true;
                    return !ALL_CONTEXT_FIELD_NAMES.has(field.name) && !ALL_CONTEXT_FIELD_NAMES.has(field.codeProperties);
                  })
                  .map((field: any) => {
                    // --- Mapping mode: chọn key GeoJSON ---
                    if (isMappingMode && geoJsonProperties) {
                      return (
                        <Controller
                          key={field.name}
                          name={field.name}
                          control={control}
                          defaultValue=""
                          render={({ field: cf }) => (
                            <TextField {...cf} select label={field.label} fullWidth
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

                    // --- Context field (Select từ options prop) ---
                    const ctxConfig = CONTEXT_FIELDS[field.name.toLowerCase()];
                    if (ctxConfig) {
                      const items = normalizedOptions[ctxConfig.optionsKey as keyof typeof normalizedOptions] || [];
                      const disabled = readOnly || !!(ctxConfig.disableOnEdit && initialValues?.length);
                      return (
                        <Controller key={field.name} name={field.name} control={control}
                          defaultValue={filters[field.name as keyof typeof filters] || ""}
                          render={({ field: cf }) => (
                            <TextField {...cf} select label={field.label} fullWidth
                              InputLabelProps={{ shrink: true }} disabled={disabled}
                              error={!!errors[field.name]}
                              helperText={errors[field.name] ? (errors[field.name] as any).message : ''}>
                              <MenuItem value=""><em>-- Không chọn --</em></MenuItem>
                              {items.map(i => <MenuItem key={i.id} value={i.id}>{i.name}</MenuItem>)}
                            </TextField>
                          )}
                        />
                      );
                    }

                    // --- Dynamic select field (Select từ Frappe API / options prop) ---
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
                            <TextField {...cf} select label={field.label} fullWidth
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

                    // --- Default: text/number input ---
                    return (
                      <TextField
                        key={field.name}
                        {...register(field.name, { valueAsNumber: field.type === 'number' })}
                        label={field.label}
                        type={field.type === 'number' ? 'number' : 'text'}
                        fullWidth
                        InputLabelProps={{ shrink: true }} disabled={readOnly}
                        error={!!errors[field.name]}
                        helperText={errors[field.name] ? (errors[field.name] as any).message : ''}
                      />
                    );
                  })}

                {errors.projectId && (errors.projectId as any).message?.includes('At least one context') && (
                  <div className="p-2 bg-red-50 text-red-600 border border-red-200 rounded text-sm">
                    {(errors.projectId as any).message}
                  </div>
                )}
              </div>
            </TabPanel>

            {/* TAB 2: 3D Settings */}
            {!isMappingMode && (
              <TabPanel value={tabIndex} index={1}>
                <div className="grid grid-cols-1 gap-3">
                  {/* 3D Model Template Select */}
                  <TextField
                    select
                    label="Mô hình 3D"
                    fullWidth
                    value={isCustomUpload ? 'custom' : modelTemplate}
                    onChange={(e) => {
                      const val = e.target.value;
                      if (val === 'custom') {
                        setIsCustomUpload(true);
                        setModelTemplate('custom');
                      } else {
                        setIsCustomUpload(false);
                        setModelTemplate(val);
                        setCustomModelUrl('');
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

                  {/* Custom glb Upload */}
                  {isCustomUpload && !readOnly && (
                    <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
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
                  <Box sx={{ p: 2, bgcolor: '#e3f2fd', borderRadius: 1 }}>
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

        {/* RIGHT COLUMN: Map (Primary Focus) - Chỉ hiển thị khi không phải drawer variant */}
        {!isMappingMode && !isDrawerVariant && (
          <Box sx={{ flex: 1, minWidth: 0, position: 'relative', display: 'flex', flexDirection: 'column', minHeight: 0 }}>
            <Box sx={{ flex: 1, position: 'relative', minHeight: 0 }}>
              <Paper
                elevation={0}
                sx={{
                  border: '1px solid #e0e0e0',
                  borderRadius: 2,
                  overflow: 'hidden',
                  height: '100%',
                  minHeight: 0,
                }}
              >
                <LocationPickerMap
                  key={
                    initialGeometry?.coordinates
                      ? `${(initialGeometry.coordinates[0] as number).toFixed(6)}_${(initialGeometry.coordinates[1] as number).toFixed(6)}`
                      : 'no-location'
                  }
                  location={location}
                  onLocationChange={readOnly ? undefined : handleLocationChange}
                  activeTabIdx={tabIndex}
                  modelUrl={resolvedModelUrl}
                  bearing={bearing3D}
                  scale={scale3D}
                  height={height3D}
                  defaultLocation={DEFAULT_LOCATION}
                  image2DUrl={image2DUrl}
                />
              </Paper>
            </Box>
          </Box>)}
      </Box>
    </form>
  );
}