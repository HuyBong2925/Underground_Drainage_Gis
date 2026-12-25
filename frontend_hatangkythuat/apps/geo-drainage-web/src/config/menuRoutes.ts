export interface MenuItemConfig {
  label: string;
  href?: string;
  icon?: string;
  perm?: string | string[];
  submenu?: MenuItemConfig[];
}

export interface MenuSectionConfig {
  section: string;
  items: MenuItemConfig[];
}

export const ROUTE_PERMISSIONS = [
  { prefix: '/admin/users', perm: 'admin:users' },
  { prefix: '/admin/audit-log', perm: 'admin:users' },
  { prefix: '/admin/trash', perm: 'admin:users' },
  { prefix: '/admin/settings', perm: 'admin:users' },
  { prefix: '/drainage-management/create', perm: 'drainage:edit' },
  { prefix: '/drainage-management/edit', perm: 'drainage:edit' },
  { prefix: '/drainage-management', perm: 'drainage:view' },
  { prefix: '/directories', perm: 'drainage:view' },
  { prefix: '/asset-specs', perm: 'drainage:specs' },
  { prefix: '/water-management/create', perm: 'water_supply:edit' },
  { prefix: '/water-management/edit', perm: 'water_supply:edit' },
  { prefix: '/water-management', perm: 'water_supply:view' },
  { prefix: '/water-directories', perm: 'water_supply:view' },
  { prefix: '/water-asset-specs', perm: 'water_supply:specs' },
  { prefix: '/categories/pipe-material', perm: 'water_supply:view' },
  { prefix: '/cable-management/create', perm: 'electric_cable:edit' },
  { prefix: '/cable-management/edit', perm: 'electric_cable:edit' },
  { prefix: '/cable-management', perm: 'electric_cable:view' },
  { prefix: '/cable-directories', perm: 'electric_cable:view' },
  { prefix: '/cable-asset-specs', perm: 'electric_cable:specs' },
  { prefix: '/telecom-management/create', perm: 'telecom_cable:edit' },
  { prefix: '/telecom-management/edit', perm: 'telecom_cable:edit' },
  { prefix: '/telecom-management', perm: 'telecom_cable:view' },
  { prefix: '/telecom-directories', perm: 'telecom_cable:view' },
  { prefix: '/telecom-asset-specs', perm: 'telecom_cable:specs' },
  { prefix: '/incidents/create', perm: 'incidents:report' },
  { prefix: '/incidents', perm: 'incidents:view' },
  { prefix: '/flood-events', perm: 'incidents:view' },
  { prefix: '/reports/incidents', perm: 'reports:view' },
  { prefix: '/categories/incident-level', perm: 'categories:incident' },
  { prefix: '/categories/incident-source', perm: 'categories:incident' },
  { prefix: '/categories/drain-incident-type', perm: 'categories:incident' },
  { prefix: '/categories/structural-condition', perm: 'categories:incident' },
  { prefix: '/inspections/create', perm: 'inspections:create' },
  { prefix: '/inspections', perm: 'inspections:view' },
  { prefix: '/categories/inspection-type', perm: 'categories:inspection' },
  { prefix: '/categories/drain-condition-level', perm: 'categories:inspection' },
  { prefix: '/condition-styles', perm: 'inspections:view' },
  { prefix: '/categories/drain-plan-type', perm: 'categories:plan' },
  { prefix: '/categories/priority-level', perm: 'categories:plan' },
  { prefix: '/work-orders/create', perm: 'work_orders:assign' },
  { prefix: '/work-orders', perm: 'work_orders:view' },
  { prefix: '/work-logs', perm: 'work_orders:view' },
  { prefix: '/pump-logs', perm: 'work_orders:view' },
  { prefix: '/categories/drain-maintenance-action', perm: 'categories:work' },
  { prefix: '/acceptances/create', perm: 'acceptances:create' },
  { prefix: '/acceptances', perm: 'acceptances:view' },
  { prefix: '/categories/acceptance-result', perm: 'categories:acceptance' },
  { prefix: '/projects', perm: 'projects:view' },
  { prefix: '/project-drafts', perm: 'projects:view' },
  { prefix: '/project-changes', perm: 'projects:view' },
  { prefix: '/catchment-zones', perm: 'org:view' },
  { prefix: '/subzones', perm: 'org:view' },
  { prefix: '/areas', perm: 'org:view' },
  { prefix: '/routes', perm: 'org:view' },
  { prefix: '/units', perm: 'org:view' },
  { prefix: '/media', perm: 'media:view' },
  { prefix: '/reports', perm: 'reports:view' },
];

export const MENU_CONFIGS: MenuSectionConfig[] = [
  {
    section: 'Bản đồ & Tổng quan',
    items: [
      { label: 'Tổng quan', href: '/', icon: 'ri-dashboard-line' },
      { label: 'Công việc của tôi', href: '/my-tasks', icon: 'ri-user-star-line' },
      {
        label: 'Bản đồ hạ tầng',
        href: '/maps',
        icon: 'ri-map-2-line',
        perm: ['drainage:view', 'water_supply:view', 'electric_cable:view', 'telecom_cable:view'],
      },
    ],
  },
  {
    section: 'Quản lý hạ tầng',
    items: [
      {
        label: 'Hạ tầng thoát nước',
        icon: 'ri-water-flash-line',
        perm: 'drainage:view',
        submenu: [
          { label: 'Danh sách tài sản', href: '/drainage-management', icon: 'ri-list-unordered' },
          { label: 'Lớp bản đồ', href: '/directories', icon: 'ri-stack-line' },
          { label: 'Thông số kỹ thuật', href: '/asset-specs', icon: 'ri-settings-line', perm: 'drainage:specs' },
        ],
      },
      {
        label: 'Hạ tầng cấp nước',
        icon: 'ri-drop-line',
        perm: 'water_supply:view',
        submenu: [
          { label: 'Danh sách tài sản', href: '/water-management', icon: 'ri-list-unordered' },
          { label: 'Lớp bản đồ', href: '/water-directories', icon: 'ri-stack-line' },
          { label: 'Thông số kỹ thuật', href: '/water-asset-specs', icon: 'ri-settings-line', perm: 'water_supply:specs' },
        ],
      },
      {
        label: 'Cáp điện ngầm',
        icon: 'ri-flashlight-line',
        perm: 'electric_cable:view',
        submenu: [
          { label: 'Danh sách tài sản', href: '/cable-management', icon: 'ri-list-unordered' },
          { label: 'Lớp bản đồ', href: '/cable-directories', icon: 'ri-stack-line' },
          { label: 'Thông số kỹ thuật', href: '/cable-asset-specs', icon: 'ri-settings-line', perm: 'electric_cable:specs' },
        ],
      },
      {
        label: 'Cáp viễn thông',
        icon: 'ri-signal-tower-line',
        perm: 'telecom_cable:view',
        submenu: [
          { label: 'Danh sách tài sản', href: '/telecom-management', icon: 'ri-list-unordered' },
          { label: 'Lớp bản đồ', href: '/telecom-directories', icon: 'ri-stack-line' },
          { label: 'Thông số kỹ thuật', href: '/telecom-asset-specs', icon: 'ri-settings-line', perm: 'telecom_cable:specs' },
        ],
      },
    ],
  },
  {
    section: 'Vận hành & Bảo trì',
    items: [
      {
        label: 'Sự cố & Phản ánh',
        icon: 'ri-alarm-warning-line',
        perm: 'incidents:view',
        submenu: [
          { label: 'Báo cáo sự cố', href: '/incidents/create', icon: 'ri-add-circle-line', perm: 'incidents:report' },
          { label: 'Danh sách sự cố', href: '/incidents', icon: 'ri-list-check' },
          { label: 'Sự kiện ngập', href: '/flood-events', icon: 'ri-drop-line' },
        ],
      },
      {
        label: 'Kiểm tra kỹ thuật',
        icon: 'ri-search-eye-line',
        perm: 'inspections:view',
        submenu: [
          { label: 'Tạo phiếu kiểm tra', href: '/inspections/create', icon: 'ri-add-circle-line', perm: 'inspections:create' },
          { label: 'Phiếu kiểm tra', href: '/inspections', icon: 'ri-file-list-3-line' },
          { label: 'Kiểu hiển thị tình trạng', href: '/condition-styles', icon: 'ri-palette-line' },
        ],
      },
      {
        label: 'Thi công & Công việc',
        icon: 'ri-hammer-line',
        perm: 'work_orders:view',
        submenu: [
          { label: 'Tạo công việc', href: '/work-orders/create', icon: 'ri-add-circle-line', perm: 'work_orders:assign' },
          { label: 'Phiếu công việc', href: '/work-orders', icon: 'ri-task-line' },
          { label: 'Nhật ký thi công', href: '/work-logs', icon: 'ri-file-list-2-line' },
          { label: 'Nhật ký bơm', href: '/pump-logs', icon: 'ri-water-flash-line' },
        ],
      },
      {
        label: 'Nghiệm thu công việc',
        icon: 'ri-checkbox-circle-line',
        perm: 'acceptances:view',
        submenu: [
          { label: 'Tạo biên bản nghiệm thu', href: '/acceptances/create', icon: 'ri-add-circle-line', perm: 'acceptances:create' },
          { label: 'Biên bản nghiệm thu', href: '/acceptances', icon: 'ri-checkbox-line' },
        ],
      },
      {
        label: 'Quản lý dự án',
        icon: 'ri-folder-line',
        perm: 'projects:view',
        submenu: [
          { label: 'Dự án', href: '/projects', icon: 'ri-folder-open-line' },
          { label: 'Dự thảo dự án', href: '/project-drafts', icon: 'ri-draft-line' },
          { label: 'Yêu cầu thay đổi', href: '/project-changes', icon: 'ri-git-pull-request-line' },
        ],
      },
    ],
  },
  {
    section: 'Thống kê & Quản trị',
    items: [
      {
        label: 'Báo cáo & Thống kê',
        icon: 'ri-file-chart-line',
        perm: 'reports:view',
        submenu: [
          { label: 'Theo loại tài sản', href: '/reports/asset-subtypes', icon: 'ri-subtract-line' },
          { label: 'Theo khu vực', href: '/reports/areas', icon: 'ri-subtract-line' },
          { label: 'Thống kê sự cố', href: '/reports/incidents', icon: 'ri-subtract-line' },
          { label: 'Phiếu công việc', href: '/reports/work-orders', icon: 'ri-subtract-line' },
          { label: 'Đơn vị thực hiện', href: '/reports/units', icon: 'ri-subtract-line' },
          { label: 'Kết quả kiểm tra', href: '/reports/inspections', icon: 'ri-subtract-line' },
          { label: 'Báo cáo định kỳ', href: '/reports/periodic', icon: 'ri-subtract-line' },
        ],
      },
      { label: 'Người dùng & Quyền', href: '/admin/users', icon: 'ri-shield-user-line', perm: 'admin:users' },
      { label: 'Nhật ký hoạt động', href: '/admin/audit-log', icon: 'ri-history-line', perm: 'admin:users' },
      { label: 'Thùng rác', href: '/admin/trash', icon: 'ri-delete-bin-line', perm: 'admin:users' },
      { label: 'Cài đặt hệ thống', href: '/admin/settings', icon: 'ri-settings-4-line', perm: 'admin:users' },
    ],
  },
  {
    section: 'Cấu hình & Danh mục',
    items: [
      {
        label: 'Danh mục sự cố',
        icon: 'ri-flag-line',
        perm: 'categories:incident',
        submenu: [
          { label: 'Mức độ sự cố', href: '/categories/incident-level', icon: 'ri-subtract-line' },
          { label: 'Nguồn sự cố', href: '/categories/incident-source', icon: 'ri-subtract-line' },
          { label: 'Loại sự cố', href: '/categories/drain-incident-type', icon: 'ri-subtract-line' },
          { label: 'Tình trạng kết cấu', href: '/categories/structural-condition', icon: 'ri-subtract-line' },
        ],
      },
      {
        label: 'Danh mục kiểm tra',
        icon: 'ri-list-check',
        perm: 'categories:inspection',
        submenu: [
          { label: 'Loại kiểm tra', href: '/categories/inspection-type', icon: 'ri-subtract-line' },
          { label: 'Mức tình trạng', href: '/categories/drain-condition-level', icon: 'ri-subtract-line' },
        ],
      },
      {
        label: 'Cấu hình thi công',
        icon: 'ri-settings-3-line',
        perm: ['categories:plan', 'categories:work', 'categories:acceptance'],
        submenu: [
          { label: 'Mức ưu tiên', href: '/categories/priority-level', icon: 'ri-subtract-line', perm: 'categories:plan' },
          { label: 'Loại hành động', href: '/categories/drain-maintenance-action', icon: 'ri-subtract-line', perm: 'categories:work' },
          { label: 'Phụ kiện thay thế', href: '/categories/underground-replaced-component', icon: 'ri-subtract-line', perm: 'categories:work' },
          { label: 'Kết quả nghiệm thu', href: '/categories/acceptance-result', icon: 'ri-subtract-line', perm: 'categories:acceptance' },
        ],
      },
      {
        label: 'Địa lý & Tổ chức',
        icon: 'ri-map-pin-line',
        perm: 'org:view',
        submenu: [
          { label: 'Lưu vực', href: '/catchment-zones', icon: 'ri-subtract-line' },
          { label: 'Tiểu lưu vực', href: '/subzones', icon: 'ri-subtract-line' },
          { label: 'Khu vực', href: '/areas', icon: 'ri-subtract-line' },
          { label: 'Tuyến đường', href: '/routes', icon: 'ri-subtract-line' },
          { label: 'Đơn vị quản lý', href: '/units', icon: 'ri-subtract-line' },
        ],
      },
      { label: 'Vật liệu ống', href: '/categories/pipe-material', icon: 'ri-shape-2-line', perm: 'water_supply:view' },
      { label: 'Quản lý media', href: '/media', icon: 'ri-image-line', perm: 'media:view' },
    ],
  },
];
