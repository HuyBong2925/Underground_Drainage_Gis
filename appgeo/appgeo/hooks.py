app_name = "appgeo"
app_title = "appgeo"
app_publisher = "appgeo"
app_description = "appgeo"
app_email = "appgeo@makeai.vn"
app_license = "mit"


# Frappe PostgreSQL cũ coi JSONB khác JSON và cố ép ngược JSONB -> JSON khi sync DocType.
# Việc này làm PostgreSQL rebuild GIN index trên kiểu JSON và chặn toàn bộ bench migrate.
# Hook tương thích chạy trước model sync, giữ JSONB là backing store hợp lệ của fieldtype JSON.
before_migrate = [
    "appgeo.setup.migration_compat.preserve_postgres_jsonb_columns",
]

# Auto-import fixtures + chuẩn hóa múi giờ VN (+7) after every bench migrate
after_migrate = [
    "appgeo.setup.install.run_fixtures_after_migrate",
    "appgeo.setup.install.ensure_vn_timezone",
]

# ─── Keycloak JWT Auth Hook ──────────────────────────────────────────────────
# Được Frappe gọi trước mỗi request để xác thực Bearer token từ Next.js.
# Khi request có header `Authorization: Bearer <keycloak_access_token>`,
# hook sẽ validate JWT và gọi frappe.set_user(email).
# Cài dependency trước: bench pip install "python-jose[cryptography]" requests
auth_hooks = [
    "appgeo.auth.keycloak.validate_keycloak_jwt"
]

# Fixtures – seed data for category DocTypes
# Run: bench --site <site> import-fixtures --app appgeo
fixtures = [
    {
        "doctype": "Role",
        "filters": [["name", "=", "AppGeo User"]],
    },
    {
        "doctype": "Incident Type",
        "filters": [["name", "like", "%"]],
    },
    {
        "doctype": "Incident Source",
        "filters": [["name", "like", "%"]],
    },
    {
        "doctype": "Incident Level",
        "filters": [["name", "like", "%"]],
    },
    {
        "doctype": "Inspection Type",
        "filters": [["name", "like", "%"]],
    },
    {
        "doctype": "Tree Part Condition",
        "filters": [["name", "like", "%"]],
    },
    {
        "doctype": "Leaning Status",
        "filters": [["name", "like", "%"]],
    },
    {
        "doctype": "Pest Status",
        "filters": [["name", "like", "%"]],
    },
    {
        "doctype": "Safety Level",
        "filters": [["name", "like", "%"]],
    },
    {
        "doctype": "Work Action Type",
        "filters": [["name", "like", "%"]],
    },
    {
        "doctype": "Plan Type",
        "filters": [["name", "like", "%"]],
    },
    {
        "doctype": "Priority Level",
        "filters": [["name", "like", "%"]],
    },
    {
        "doctype": "Tree Group",
        "filters": [["name", "like", "%"]],
    },
    {
        "doctype": "Acceptance Result",
        "filters": [["name", "like", "%"]],
    },
    {
        "doctype": "Underground Replaced Component",
        "filters": [["name", "like", "%"]],
    },
]

# Apps
# ------------------

# required_apps = []

# Each item in the list will be shown as an app in the apps page
# add_to_apps_screen = [
# 	{
# 		"name": "appgeo",
# 		"logo": "/assets/appgeo/logo.png",
# 		"title": "appgeo",
# 		"route": "/appgeo",
# 		"has_permission": "appgeo.api.permission.has_app_permission"
# 	}
# ]

# Includes in <head>
# ------------------

# include js, css files in header of desk.html
# app_include_css = "/assets/appgeo/css/appgeo.css"
# app_include_js = "/assets/appgeo/js/appgeo.js"

# include js, css files in header of web template
# web_include_css = "/assets/appgeo/css/appgeo.css"
# web_include_js = "/assets/appgeo/js/appgeo.js"

# include custom scss in every website theme (without file extension ".scss")
# website_theme_scss = "appgeo/public/scss/website"

# include js, css files in header of web form
# webform_include_js = {"doctype": "public/js/doctype.js"}
# webform_include_css = {"doctype": "public/css/doctype.css"}

# include js in page
# page_js = {"page" : "public/js/file.js"}

# include js in doctype views
# doctype_js = {"doctype" : "public/js/doctype.js"}
# doctype_list_js = {"doctype" : "public/js/doctype_list.js"}
# doctype_tree_js = {"doctype" : "public/js/doctype_tree.js"}
# doctype_calendar_js = {"doctype" : "public/js/doctype_calendar.js"}

# Svg Icons
# ------------------
# include app icons in desk
# app_include_icons = "appgeo/public/icons.svg"

# Home Pages
# ----------

# application home page (will override Website Settings)
# home_page = "login"

# website user home page (by Role)
# role_home_page = {
# 	"Role": "home_page"
# }

# Generators
# ----------

# automatically create page for each record of this doctype
# website_generators = ["Web Page"]

# automatically load and sync documents of this doctype from downstream apps
# importable_doctypes = [doctype_1]

# Jinja
# ----------

# add methods and filters to jinja environment
# jinja = {
# 	"methods": "appgeo.utils.jinja_methods",
# 	"filters": "appgeo.utils.jinja_filters"
# }

# Installation
# ------------

# before_install = "appgeo.install.before_install"
# after_install = "appgeo.install.after_install"

# Uninstallation
# ------------

# before_uninstall = "appgeo.uninstall.before_uninstall"
# after_uninstall = "appgeo.uninstall.after_uninstall"

# Integration Setup
# ------------------
# To set up dependencies/integrations with other apps
# Name of the app being installed is passed as an argument

# before_app_install = "appgeo.utils.before_app_install"
# after_app_install = "appgeo.utils.after_app_install"

# Integration Cleanup
# -------------------
# To clean up dependencies/integrations with other apps
# Name of the app being uninstalled is passed as an argument

# before_app_uninstall = "appgeo.utils.before_app_uninstall"
# after_app_uninstall = "appgeo.utils.after_app_uninstall"

# Desk Notifications
# ------------------
# See frappe.core.notifications.get_notification_config

# notification_config = "appgeo.notifications.get_notification_config"

# Permissions
# -----------
# Permissions evaluated in scripted ways

permission_query_conditions = {
	"Underground Incident": "appgeo.underground_infrastructure.doctype.underground_incident.underground_incident.get_permission_query_conditions",
	"Underground Inspection": "appgeo.underground_infrastructure.doctype.underground_inspection.underground_inspection.get_permission_query_conditions",
	"Underground Work Order": "appgeo.underground_infrastructure.doctype.underground_work_order.underground_work_order.get_permission_query_conditions",
	"Underground Asset": "appgeo.underground_infrastructure.permissions.get_permission_query_conditions_asset",
	"Underground Asset Spec": "appgeo.underground_infrastructure.permissions.get_permission_query_conditions_asset",
	"Underground Incident Asset": "appgeo.underground_infrastructure.permissions.get_permission_query_conditions_incident_asset",
	"Underground Inspection Asset": "appgeo.underground_infrastructure.permissions.get_permission_query_conditions_inspection_asset",
	"Underground Work Order Asset": "appgeo.underground_infrastructure.permissions.get_permission_query_conditions_work_order_asset",
	"Drainage Acceptance": "appgeo.underground_infrastructure.permissions.get_permission_query_conditions_drainage_acceptance",
}

# has_permission = {
# 	"Event": "frappe.desk.doctype.event.event.has_permission",
# }

# Document Events
# ---------------
# Hook on document methods and events

# doc_events = {
# 	"*": {
# 		"on_update": "method",
# 		"on_cancel": "method",
# 		"on_trash": "method"
# 	}
# }

# Scheduled Tasks
# ---------------

scheduler_events = {
	"daily": [
		"appgeo.underground_infrastructure.tasks.check_work_order_deadlines"
	],
}

# Testing
# -------

# before_tests = "appgeo.install.before_tests"

# Extend DocType Class
# ------------------------------
#
# Specify custom mixins to extend the standard doctype controller.
# extend_doctype_class = {
# 	"Task": "appgeo.custom.task.CustomTaskMixin"
# }

# Overriding Methods
# ------------------------------
#
# override_whitelisted_methods = {
# 	"frappe.desk.doctype.event.event.get_events": "appgeo.event.get_events"
# }
#
# each overriding function accepts a `data` argument;
# generated from the base implementation of the doctype dashboard,
# along with any modifications made in other Frappe apps
# override_doctype_dashboards = {
# 	"Task": "appgeo.task.get_dashboard_data"
# }

# exempt linked doctypes from being automatically cancelled
#
# auto_cancel_exempted_doctypes = ["Auto Repeat"]

# Ignore links to specified DocTypes when deleting documents
# -----------------------------------------------------------

# ignore_links_on_delete = ["Communication", "ToDo"]

# Request Events
# ----------------
# before_request = ["appgeo.utils.before_request"]
# after_request = ["appgeo.utils.after_request"]

# Job Events
# ----------
# before_job = ["appgeo.utils.before_job"]
# after_job = ["appgeo.utils.after_job"]

# User Data Protection
# --------------------

# user_data_fields = [
# 	{
# 		"doctype": "{doctype_1}",
# 		"filter_by": "{filter_by}",
# 		"redact_fields": ["{field_1}", "{field_2}"],
# 		"partial": 1,
# 	},
# 	{
# 		"doctype": "{doctype_2}",
# 		"filter_by": "{filter_by}",
# 		"partial": 1,
# 	},
# 	{
# 		"doctype": "{doctype_3}",
# 		"strict": False,
# 	},
# 	{
# 		"doctype": "{doctype_4}"
# 	}
# ]

# Authentication and authorization
# --------------------------------

# auth_hooks = [
# 	"appgeo.auth.validate"
# ]

# Automatically update python controller files with type annotations for this app.
# export_python_type_annotations = True

# default_log_clearing_doctypes = {
# 	"Logging DocType Name": 30  # days to retain logs
# }

# Translation
# ------------
# List of apps whose translatable strings should be excluded from this app's translations.
# ignore_translatable_strings_from = []
