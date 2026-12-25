export interface CategoryConfig {
  doctype: string;
  labelField: string;
  title: string;
  labelTitle: string;
}

export const CATEGORY_CONFIGS: Record<string, CategoryConfig> = {
  'incident-level': {
    doctype: 'Incident Level',
    labelField: 'incident_level',
    title: 'Mức độ sự cố',
    labelTitle: 'Tên mức độ',
  },
  'incident-source': {
    doctype: 'Incident Source',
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
    doctype: 'Inspection Type',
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
    doctype: 'Priority Level',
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
    doctype: 'Acceptance Result',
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
};
