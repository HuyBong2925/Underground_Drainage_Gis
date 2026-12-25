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
    doctype: 'Streetlight Incident Source',
    labelField: 'incident_source',
    title: 'Nguồn sự cố',
    labelTitle: 'Tên nguồn',
  },
  'incident-type': {
    doctype: 'Streetlight Incident Type',
    labelField: 'incident_type',
    title: 'Loại sự cố',
    labelTitle: 'Tên loại',
  },
  'inspection-type': {
    doctype: 'Streetlight Inspection Type',
    labelField: 'inspection_type',
    title: 'Loại kiểm tra',
    labelTitle: 'Tên loại',
  },
  'electrical-status': {
    doctype: 'Streetlight Electrical Status',
    labelField: 'electrical_status_name',
    title: 'Tình trạng điện',
    labelTitle: 'Tên tình trạng',
  },
  'pole-condition': {
    doctype: 'Streetlight Pole Condition',
    labelField: 'pole_condition_name',
    title: 'Tình trạng cột',
    labelTitle: 'Tên tình trạng',
  },
  'wiring-condition': {
    doctype: 'Streetlight Wiring Condition',
    labelField: 'wiring_condition_name',
    title: 'Tình trạng dây điện',
    labelTitle: 'Tên tình trạng',
  },
  'plan-type': {
    doctype: 'Streetlight Plan Type',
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
  'work-action-type': {
    doctype: 'Streetlight Work Action Type',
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
};
