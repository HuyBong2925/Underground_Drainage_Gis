import frappe


@frappe.whitelist()
def get_unread_count():
    return {"count": 0}


@frappe.whitelist()
def list_my_notifications(limit=20, offset=0):
    return {"data": [], "total": 0}


@frappe.whitelist()
def mark_read(name=None):
    return {"success": True}


@frappe.whitelist()
def mark_all_read():
    return {"success": True}


@frappe.whitelist()
def delete_notification(name=None):
    return {"success": True}


@frappe.whitelist(methods=["POST"])
def push_notification(**kwargs):
    return {"success": True}
