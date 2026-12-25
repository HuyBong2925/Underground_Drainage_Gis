frappe.ui.form.on("Green Tree Inspection", {
    refresh(frm) {
        ["before_image", "after_image"].forEach((field) => {
            const group_code = frm.doc[field];
            if (group_code) {
                frm.fields_dict[field].set_description(
                    `<a href="/app/attachment?attachment_group=${group_code}" target="_blank">
                        Xem danh sách ảnh
                    </a>`
                );
            }
        });

        if (!frm.is_new()) {
            frm.add_custom_button("Upload Ảnh Trước", () => upload_image(frm, "before"), "Ảnh");
            frm.add_custom_button("Upload Ảnh Sau", () => upload_image(frm, "after"), "Ảnh");
        }
    },
});

function upload_image(frm, image_type) {
    const label = image_type === "before" ? "Ảnh Trước" : "Ảnh Sau";
    new frappe.ui.Dialog({
        title: `Thêm ${label}`,
        fields: [
            {
                fieldname: "attachment_name",
                fieldtype: "Data",
                label: "Tên ảnh",
                reqd: 1,
            },
            {
                fieldname: "file_url",
                fieldtype: "Data",
                label: "File URL (S3)",
                reqd: 1,
            },
            {
                fieldname: "s3_bucket",
                fieldtype: "Data",
                label: "S3 Bucket",
            },
            {
                fieldname: "s3_object_key",
                fieldtype: "Data",
                label: "S3 Object Key",
            },
            {
                fieldname: "mime_type",
                fieldtype: "Data",
                label: "MIME Type",
                default: "image/jpeg",
            },
        ],
        primary_action_label: "Lưu",
        primary_action(values) {
            frappe.call({
                method: "appgeo.tree_management.doctype.green_tree_inspection.green_tree_inspection.create_inspection_image_group",
                args: {
                    inspection_name: frm.doc.name,
                    image_type: image_type,
                    attachment_name: values.attachment_name,
                    file_url: values.file_url,
                    s3_bucket: values.s3_bucket || "",
                    s3_object_key: values.s3_object_key || "",
                    mime_type: values.mime_type || "",
                },
                callback(r) {
                    if (r.message) {
                        frappe.show_alert({
                            message: `Đã lưu ảnh. Group: ${r.message.attachment_group_code}`,
                            indicator: "green",
                        });
                        frm.reload_doc();
                    }
                },
            });
            this.hide();
        },
    }).show();
}
