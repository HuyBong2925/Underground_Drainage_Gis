'use client';
import React, { useEffect, useState } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import Skeleton from '@mui/material/Skeleton';
import { toast } from 'react-toastify';
import DynamicForm from '@/components/DynamicForm';
import { buildDrainagePropertiesGeojson, getDrainageGeometryType } from '@/config/drainageAssetConfig';
import { getInfrastructureConfig } from '@/config/infrastructure';
import { useSystemSettings } from '@/lib/hooks/useSystemSettings';

interface LookupsState {
  projects: any[];
  roads: any[];
  regions: any[];
  directories: any[];
  catchmentZones: any[];
  drainageSubzones: any[];
  managementUnits: any[];
  executionUnits: any[];
}

export default function DrainageAssetCreatePage() {
  const router = useRouter();
  const pathname = usePathname();
  const config = getInfrastructureConfig(pathname);
  const basePath = config.basePath;

  const [loading, setLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [lookups, setLookups] = useState<LookupsState>({
    projects: [],
    roads: [],
    regions: [],
    directories: [],
    catchmentZones: [],
    drainageSubzones: [],
    managementUnits: [],
    executionUnits: [],
  });

  const { projects, roads, regions, directories, catchmentZones, drainageSubzones, managementUnits, executionUnits } = lookups;

  const { defaultMapLat: DEFAULT_LAT, defaultMapLng: DEFAULT_LNG } = useSystemSettings();

  useEffect(() => {
    const fetchContextData = async () => {
      setLoading(true);
      try {
        const [proj, rd, reg, dir, catchZones, subzones, mgmtUnits, execUnits] = await Promise.all([
          config.api.getProjects(),
          config.api.getRoads(),
          config.api.getRegions(),
          config.api.getDirectories(),
          config.api.getCatchmentZones(),
          config.api.getDrainageSubzones(),
          config.api.getManagementUnits(),
          config.api.getExecutionUnits(),
        ]);
        setLookups({
          projects: proj || [],
          roads: rd || [],
          regions: reg || [],
          directories: dir || [],
          catchmentZones: catchZones || [],
          drainageSubzones: subzones || [],
          managementUnits: mgmtUnits || [],
          executionUnits: execUnits || [],
        });
      } catch (err) {
        console.error('Failed to fetch initial context data for create asset page', err);
        toast.error('Không thể tải danh mục cấu hình.');
      } finally {
        setLoading(false);
      }
    };
    fetchContextData();
  }, [config]);

  const handleAssetSubmit = async (data: any) => {
    setIsSubmitting(true);
    try {
      const idDir = data.idDirectory;
      const schemaKey = `${config.type.toLowerCase()}_schema_${idDir}`;
      const storedSchemaStr = localStorage.getItem(schemaKey);
      const payloadTemplate = storedSchemaStr ? JSON.parse(storedSchemaStr) : [];
      let nameObject: string = '';

      const updatedListProperties = (payloadTemplate || []).map((prop: any) => {
        const code = (prop.codeProperties || '').toUpperCase();
        if ((code === 'IDPROJECT' || code === 'PROJECTID') && data.projectId) {
          return { ...prop, defalutValue: String(data.projectId) };
        }
        if ((code === 'IDROAD' || code === 'ROADID') && data.roadId) {
          return { ...prop, defalutValue: String(data.roadId) };
        }
        if ((code === 'IDAREA' || code === 'IDREGION' || code === 'AREA_CODE') && data.area_code) {
          return { ...prop, defalutValue: String(data.area_code) };
        }
        if ((code === 'CATCHMENTZONE' || code === 'CATCHMENT_ZONE') && data.catchment_zone) {
          return { ...prop, defalutValue: String(data.catchment_zone) };
        }
        if ((code === 'DRAINAGESUBZONE' || code === 'DRAINAGE_SUBZONE') && data.drainage_subzone) {
          return { ...prop, defalutValue: String(data.drainage_subzone) };
        }
        if ((code === 'IDSPEC' || code === 'SPEC_ID') && data.spec_id) {
          return { ...prop, defalutValue: String(data.spec_id) };
        }
        if (code === 'IDDIRECTORY' && data.idDirectory) {
          return { ...prop, defalutValue: String(data.idDirectory) };
        }
        if ((code === 'DONVIQUANLY' || code === 'MANAGEMENTUNITSID' || code === 'MANAGEMENT_UNITS_ID') && data.management_units_id) {
          return { ...prop, defalutValue: String(data.management_units_id) };
        }
        if ((code === 'DONVIVANHANH' || code === 'EXECUTIONUNITSID' || code === 'EXECUTION_UNITS_ID') && data.execution_units_id) {
          return { ...prop, defalutValue: String(data.execution_units_id) };
        }

        const formValue = data[prop.codeProperties];
        if (prop.nameProperties === 'Tên') {
          nameObject = formValue;
        }

        if (formValue !== undefined && formValue !== '' && formValue !== prop.defalutValue) {
          return { ...prop, defalutValue: String(formValue) };
        }
        return prop;
      });

      const assetSubtype = data.asset_subtype || null;
      const selectedSpec = data.drainage_spec || null;
      const geometryData = data.geometry || {
        type: getDrainageGeometryType(assetSubtype),
        coordinates: [DEFAULT_LNG, DEFAULT_LAT],
      };
      const geometryType = geometryData?.type || getDrainageGeometryType(assetSubtype);
      const propertiesGeojson = data.propertiesGeojson || buildDrainagePropertiesGeojson(geometryType, selectedSpec);
      const managementUnit = data.management_units_id || data.MANAGEMENTUNITSID || data.DONVIQUANLY || null;
      const executionUnit = data.execution_units_id || data.EXECUTIONUNITSID || data.DONVIVANHANH || null;

      const payload = {
        id: crypto.randomUUID(),
        nameObject: nameObject,
        idDirectory: idDir,
        projectId: data.projectId || null,
        roadId: data.roadId || null,
        area_code: data.area_code || null,
        asset_subtype: assetSubtype,
        spec_id: data.spec_id || null,
        catchment_zone: data.catchment_zone || data.CATCHMENTZONE || null,
        drainage_subzone: data.drainage_subzone || data.DRAINAGESUBZONE || null,
        management_units_id: managementUnit,
        execution_units_id: executionUnit,
        listProperties: updatedListProperties,
        geometry: geometryData,
        object3D: data.object3D || null,
        propertiesGeojson: propertiesGeojson,
      };

      await config.api.createAsset(payload);
      toast.success('Tài sản đã được tạo thành công!');
      router.push(basePath);
    } catch (err) {
      console.error('Lỗi khi tạo tài sản', err);
      toast.error('Lỗi khi tạo tài sản.');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (loading) {
    return (
      <Box p={2}>
        <Skeleton variant="text" width={280} height={32} sx={{ mb: 1.5 }} />
        <Box sx={{ display: 'flex', flexDirection: { xs: 'column', md: 'row' }, gap: 2.5, height: { xs: 'auto', md: 'calc(100vh - 110px)' } }}>
          <Skeleton variant="rectangular" sx={{ width: { xs: '100%', md: '38%' }, minWidth: { md: 320 }, maxWidth: { md: 540 }, height: { xs: 400, md: '100%' }, borderRadius: 2 }} />
          <Skeleton variant="rectangular" sx={{ flex: 1, height: { xs: 400, md: '100%' }, borderRadius: 2 }} />
        </Box>
      </Box>
    );
  }

  return (
    <Box p={2}>
      <Typography variant="subtitle1" fontWeight="bold" color="text.primary" sx={{ mb: 1.5 }}>
        Thêm tài sản {config.title.replace(/^Quản lý( tài sản)?\s*/i, '').toLowerCase()} mới
      </Typography>
      <DynamicForm
        onSubmit={handleAssetSubmit}
        onCancel={() => router.push(basePath)}
        options={{
          projects,
          roads,
          regions,
          directories,
          catchmentZones,
          drainageSubzones,
          managementUnits,
          executionUnits,
        }}
        isMappingMode={false}
        appMode="drainage"
        variant="page"
        isSubmitting={isSubmitting}
        infrastructureType={config.type}
      />
    </Box>
  );
}
