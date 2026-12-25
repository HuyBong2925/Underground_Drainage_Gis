export interface CategoryConfig {
  doctype: string;
  labelField: string;
  title: string;
  labelTitle: string;
}

export const CATEGORY_CONFIGS: Record<string, CategoryConfig> = {
  'incident-level': {
    doctype: 'Drain Incident Level',
    labelField: 'incident_level',
    title: 'Mức độ sự cố',
    labelTitle: 'Tên mức độ',
  },
  'incident-source': {
    doctype: 'Drain Incident Source',
    labelField: 'incident_source',
    title: 'Nguồn sự cố',
    labelTitle: 'Tên nguồn',
  },
  'incident-type': {
    doctype: 'Incident Type',
    labelField: 'incident_type',
    title: 'Loại sự cố',
    labelTitle: 'Tên loại',
  },
  'inspection-type': {
    doctype: 'Drain Inspection Type',
    labelField: 'inspection_type',
    title: 'Loại kiểm tra',
    labelTitle: 'Tên loại',
  },
  'leaning-status': {
    doctype: 'Leaning Status',
    labelField: 'leaning_status_name',
    title: 'Trạng thái nghiêng',
    labelTitle: 'Tên trạng thái',
  },
  'pest-status': {
    doctype: 'Pest Status',
    labelField: 'pest_status_name',
    title: 'Trạng thái sâu bệnh',
    labelTitle: 'Tên trạng thái',
  },
  'plan-type': {
    doctype: 'Plan Type',
    labelField: 'plan_type_name',
    title: 'Loại kế hoạch',
    labelTitle: 'Tên loại',
  },
  'priority-level': {
    doctype: 'Drain Priority Level',
    labelField: 'priority_level_name',
    title: 'Mức ưu tiên',
    labelTitle: 'Tên mức',
  },
  'safety-level': {
    doctype: 'Safety Level',
    labelField: 'safety_level_name',
    title: 'Mức an toàn',
    labelTitle: 'Tên mức',
  },
  'tree-part-condition': {
    doctype: 'Tree Part Condition',
    labelField: 'condition_name',
    title: 'Tình trạng bộ phận cây',
    labelTitle: 'Tên tình trạng',
  },
  'work-action-type': {
    doctype: 'Work Action Type',
    labelField: 'action_type_name',
    title: 'Loại hành động công việc',
    labelTitle: 'Tên hành động',
  },
  'acceptance-result': {
    doctype: 'Drain Acceptance Result',
    labelField: 'result_name',
    title: 'Kết quả nghiệm thu',
    labelTitle: 'Tên kết quả',
  },
  'tree-group': {
    doctype: 'Tree Group',
    labelField: 'tree_group_name',
    title: 'Nhóm cây',
    labelTitle: 'Tên nhóm',
  },
  'drain-condition-level': {
    doctype: 'Drain Condition Level',
    labelField: 'condition_level_name',
    title: 'Mức tình trạng',
    labelTitle: 'Tên mức',
  },
  'drain-incident-type': {
    doctype: 'Drain Incident Type',
    labelField: 'incident_type',
    title: 'Loại sự cố',
    labelTitle: 'Tên loại',
  },
  'structural-condition': {
    doctype: 'Drainage Structural Condition',
    labelField: 'condition_name',
    title: 'Tình trạng kết cấu',
    labelTitle: 'Tên tình trạng',
  },
  'drain-maintenance-action': {
    doctype: 'Drain Maintenance Action',
    labelField: 'action_type_name',
    title: 'Hành động bảo trì',
    labelTitle: 'Tên hành động',
  },
  'catchment-zone': {
    doctype: 'Catchment Zone',
    labelField: 'zone_name',
    title: 'Lưu vực',
    labelTitle: 'Tên lưu vực',
  },
  'drainage-subzone': {
    doctype: 'Drainage Subzone',
    labelField: 'subzone_name',
    title: 'Tiểu lưu vực',
    labelTitle: 'Tên tiểu lưu vực',
  },
  'pipe-material': {
    doctype: 'Pipe Material',
    labelField: 'material_name',
    title: 'Vật liệu ống',
    labelTitle: 'Tên vật liệu',
  },
  // Doctype hợp nhất thay cho Drain Replaced Component + Water Supply Replaced
  // Component (đã gộp ở backend, patch consolidate_replaced_components) —
  // dùng chung cho mọi loại hạ tầng, phân biệt qua field infrastructure_type.
  'underground-replaced-component': {
    doctype: 'Underground Replaced Component',
    labelField: 'component_name',
    title: 'Phụ kiện thay thế',
    labelTitle: 'Tên phụ kiện',
  },
};
