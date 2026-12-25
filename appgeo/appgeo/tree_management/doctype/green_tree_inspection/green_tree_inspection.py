import frappe
from frappe.model.document import Document


class GreenTreeInspection(Document):
    pass


@frappe.whitelist()
def create_inspection_image_group(
    inspection_name,
    image_type,
    attachment_name,
    s3_bucket,
    s3_object_key,
    file_url,
    file_name=None,
    file_extension=None,
    mime_type=None,
    file_size=None,
    thumbnail_url=None,
):
    """
    Tạo Attachment Group + Attachment cho before_image hoặc after_image,
    sau đó gán attachment_group_code vào trường tương ứng của inspection.

    image_type: "before" | "after"
    """
    if image_type not in ("before", "after"):
        frappe.throw("image_type phải là 'before' hoặc 'after'")

    inspection = frappe.get_doc("Green Tree Inspection", inspection_name)
    field_name = "before_image" if image_type == "before" else "after_image"

    # Lấy hoặc tạo Attachment Group cho inspection này
    existing_group = inspection.get(field_name)
    if existing_group and frappe.db.exists("Attachment Group", existing_group):
        group_code = existing_group
    else:
        group_label = f"{'Before' if image_type == 'before' else 'After'} - {inspection_name}"
        group = frappe.get_doc({
            "doctype": "Attachment Group",
            "attachment_group_name": group_label,
            "is_active": 1,
        })
        group.insert(ignore_permissions=True)
        group_code = group.name

        # Gán group về inspection
        frappe.db.set_value("Green Tree Inspection", inspection_name, field_name, group_code)
        frappe.db.commit()

    # Tạo Attachment record
    attachment = frappe.get_doc({
        "doctype": "Attachment",
        "attachment_name": attachment_name,
        "attachment_group": group_code,
        "source_doctype": "Green Tree Inspection",
        "source_name": inspection_name,
        "s3_bucket": s3_bucket,
        "s3_object_key": s3_object_key,
        "file_url": file_url,
        "file_name": file_name,
        "file_extension": file_extension,
        "mime_type": mime_type,
        "file_size": frappe.utils.cint(file_size) if file_size else None,
        "thumbnail_url": thumbnail_url,
        "uploaded_by": frappe.session.user,
        "uploaded_at": frappe.utils.now_datetime(),
        "is_active": 1,
    })
    attachment.insert(ignore_permissions=True)
    frappe.db.commit()

    return {
        "attachment_group_code": group_code,
        "attachment_code": attachment.name,
    }
