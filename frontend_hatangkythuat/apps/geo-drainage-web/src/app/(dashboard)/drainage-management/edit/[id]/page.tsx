'use client';
import React, { useEffect, useState } from 'react';
import { useRouter, useParams, usePathname } from 'next/navigation';
import Box from '@mui/material/Box';
import Typography from '@mui/material/Typography';
import Skeleton from '@mui/material/Skeleton';
import Alert from '@mui/material/Alert';
import { toast } from 'react-toastify';
import DynamicForm from '@/components/DynamicForm';
import { buildDrainagePropertiesGeojson, getDrainageGeometryType } from '@/config/drainageAssetConfig';
import { getInfrastructureConfig } from '@/config/infrastructure';
import { useSystemSettings } from '@/lib/hooks/useSystemSettings';

export default function DrainageAssetEditPage() {
  const router = useRouter();
  const params = useParams();
  const pathname = usePathname();
  const id = decodeURIComponent((params?.id as string) || '');
  const config = getInfrastructureConfig(pathname);
  const basePath = config.basePath;

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Asset initial values
  const [initialFieldsData, setInitialFieldsData] = useState<any[] | undefined>(undefined);
  const [initialObject3D, setInitialObject3D] = useState<any>(undefined);
  const [editGeometry, setEditGeometry] = useState<any>(null);

  // Context options
  const [allProjects, setAllProjects] = useState<any[]>([]);
  const [allRoads, setAllRoads] = useState<any[]>([]);
  const [allRegions, setAllRegions] = useState<any[]>([]);
  const [allDirectories, setAllDirectories] = useState<any[]>([]);
  const [allCatchmentZones, setAllCatchmentZones] = useState<any[]>([]);
  const [allDrainageSubzones, setAllDrainageSubzones] = useState<any[]>([]);
  const [allManagementUnits, setAllManagementUnits] = useState<any[]>([]);
  const [allExecutionUnits, setAllExecutionUnits] = useState<any[]>([]);

  const { defaultMapLat: DEFAULT_LAT, defaultMapLng: DEFAULT_LNG } = useSystemSettings();

  useEffect(() => {
    if (!id) return;
    const fetchAssetAndContext = async () => {
      setLoading(true);
      try {
        const [assetRes, proj, rd, reg, dir, catchZones, subzones, mgmtUnits, execUnits] = await Promise.all([
          config.api.getAsset(id),
          config.api.getProjects(),
          config.api.getRoads(),
          config.api.getRegions(),
          config.api.getDirectories(),
          config.api.getCatchmentZones(),
          config.api.getDrainageSubzones(),
          config.api.getManagementUnits(),
          config.api.getExecutionUnits(),
        ]);

        if (assetRes.fields) {
          setInitialFieldsData(assetRes.fields);
        }
        if (assetRes.object3D) {
          setInitialObject3D(assetRes.object3D);
        }
        if (assetRes.geometry) {
          setEditGeometry(assetRes.geometry);
        }

        setAllProjects(proj);
        setAllRoads(rd);
        setAllRegions(reg);
        setAllDirectories(dir);
        setAllCatchmentZones(catchZones);
        setAllDrainageSubzones(subzones);
        setAllManagementUnits(mgmtUnits);
        setAllExecutionUnits(execUnits);
      } catch (err) {
        console.error('Failed to load asset details for edit page', err);
        setError(`Không thể tải dữ liệu tài sản ${config.title.replace(/^Quản lý( tài sản)?\s*/i, '').toLowerCase()}.`);
      } finally {
        setLoading(false);
      }
    };
    fetchAssetAndContext();
  }, [id, config]);

  const handleAssetSubmit = async (data: any) => {
    setIsSubmitting(true);
    try {
      const idDir = data.idDirectory;
      const assetKey = `${config.type.toLowerCase()}_asset_${id}`;
      const storeTreeData = JSON.parse(localStorage.getItem(assetKey) || '{}');
      const payloadTemplate = storeTreeData.listProperties || [];
      let nameObject: string = '';

      let updatedListProperties = payloadTemplate.map((prop: any) => {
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
        id: id,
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

      await config.api.updateAsset(payload);
      toast.success('Tài sản đã được cập nhật thành công!');
      router.push(basePath);
    } catch (err) {
      console.error('Lỗi khi cập nhật tài sản', err);
      toast.error('Lỗi khi cập nhật tài sản.');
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

  if (error) {
    return (
      <Box p={3}>
        <Alert severity="error">{error}</Alert>
      </Box>
    );
  }

  return (
    <Box p={2}>
      <Typography variant="subtitle1" fontWeight="bold" color="text.primary" sx={{ mb: 1.5 }}>
        Chỉnh sửa tài sản {config.title.replace(/^Quản lý( tài sản)?\s*/i, '').toLowerCase()}
      </Typography>
      <DynamicForm
        onSubmit={handleAssetSubmit}
        onCancel={() => router.push(basePath)}
        initialValues={initialFieldsData}
        initialObject3D={initialObject3D}
        initialGeometry={editGeometry || { type: 'Point', coordinates: [DEFAULT_LNG, DEFAULT_LAT] }}
        options={{
          projects: allProjects,
          roads: allRoads,
          regions: allRegions,
          directories: allDirectories,
          catchmentZones: allCatchmentZones,
          drainageSubzones: allDrainageSubzones,
          managementUnits: allManagementUnits,
          executionUnits: allExecutionUnits,
        }}
        isMappingMode={false}
        appMode="drainage"
        variant="page"
        isSubmitting={isSubmitting}
        editingAssetId={id}
        infrastructureType={config.type}
      />
    </Box>
  );
}
