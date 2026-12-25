"""API thông báo nội bộ — gửi/đọc/đánh dấu đã xem."""
from __future__ import annotations
import json
import uuid
from datetime import datetime

import frappe

# ─── Helpers ──────────────────────────────────────────────────────────────────

def _now() -> str:
    return datetime.now().strftime("%Y-%m-%d %H:%M:%S.%f")

def _new_name() -> str:
    return f"DP-NTF-{uuid.uuid4().hex[:8].upper()}"

def _require_auth():
    if frappe.session.user == "Guest":
        frappe.throw("Vui lòng đăng nhập", frappe.AuthenticationError)


_source_app_column_ensured = False


def _ensure_source_app_column():
    """Đảm bảo bảng tabDP Notification và cột source_app tồn tại."""
    global _source_app_column_ensured
    if _source_app_column_ensured:
        return
    try:
        # Tạo bảng tabDP Notification nếu chưa tồn tại
        frappe.db.sql("""
            CREATE TABLE IF NOT EXISTS "tabDP Notification" (
                name            VARCHAR(140) PRIMARY KEY,
                creation        TIMESTAMP,
                modified        TIMESTAMP,
                modified_by     VARCHAR(140),
                owner           VARCHAR(140),
                docstatus       INTEGER DEFAULT 0,
                idx             INTEGER DEFAULT 0,
                recipient       VARCHAR(140),
                sender          VARCHAR(140),
                notif_type      VARCHAR(50),
                title           VARCHAR(255),
                message         TEXT,
                ref_doctype     VARCHAR(140),
                ref_name        VARCHAR(140),
                ref_label       VARCHAR(255),
                sector_key      VARCHAR(140),
                facility        VARCHAR(140),
                sub_table_key   VARCHAR(140),
                row_name        VARCHAR(140),
                is_read         INTEGER DEFAULT 0,
                read_at         TIMESTAMP,
                source_app      VARCHAR(140) DEFAULT ''
            )
        """)
        # Tạo index cho recipient
        frappe.db.sql("""
            CREATE INDEX IF NOT EXISTS "idx_dp_notification_recipient"
            ON "tabDP Notification" (recipient)
        """)
        # Đảm bảo cột source_app tồn tại
        frappe.db.sql(
            'ALTER TABLE "tabDP Notification" ADD COLUMN IF NOT EXISTS source_app varchar(140) DEFAULT \'\''
        )
        _source_app_column_ensured = True
    except Exception as e:
        frappe.db.rollback()
        frappe.log_error(f"_ensure_source_app_column error: {e}", "DP Notification")


# ─── Public helper — gọi từ save_sub_row khi có assign/status thay đổi ────────

def push_notification(
    recipient: str,
    title: str,
    message: str,
    notif_type: str = "info",      # info | assign | status | acceptance
    ref_doctype: str = "",
    ref_name: str = "",
    ref_label: str = "",
    sector_key: str = "",
    facility: str = "",
    sub_table_key: str = "",
    row_name: str = "",
    sender: str = "",
    source_app: str = "",
) -> str | None:
    """Tạo một bản ghi thông báo cho recipient. Trả về name hoặc None nếu lỗi."""
    if not recipient or recipient == "Guest":
        return None
    _ensure_source_app_column()
    try:
        name = _new_name()
        now = _now()
        sender = sender or (frappe.session.user if frappe.session else "system")
        frappe.db.sql(
            """
            INSERT INTO "tabDP Notification"
              (name, creation, modified, modified_by, owner, docstatus, idx,
               recipient, sender, notif_type, title, message,
               ref_doctype, ref_name, ref_label,
               sector_key, facility, sub_table_key, row_name, is_read, source_app)
            VALUES
              (%(name)s, %(now)s, %(now)s, %(sender)s, %(sender)s, 0, 0,
               %(recipient)s, %(sender)s, %(type)s, %(title)s, %(message)s,
               %(ref_doctype)s, %(ref_name)s, %(ref_label)s,
               %(sector_key)s, %(facility)s, %(sub_table_key)s, %(row_name)s, 0, %(source_app)s)
            """,
            {
                "name": name, "now": now, "sender": sender,
                "recipient": recipient, "type": notif_type,
                "title": title[:255], "message": message,
                "ref_doctype": ref_doctype, "ref_name": ref_name,
                "ref_label": ref_label[:255] if ref_label else "",
                "sector_key": sector_key, "facility": facility,
                "sub_table_key": sub_table_key, "row_name": row_name,
                "source_app": source_app,
            }
        )
        return name
    except Exception as e:
        frappe.db.rollback()
        frappe.log_error(f"push_notification error: {e}", "DP Notification")
        return None


# ─── API endpoints ─────────────────────────────────────────────────────────────

@frappe.whitelist(methods=["GET"])
def get_my_notifications(source_app: str = ""):
    """Lấy danh sách thông báo của user hiện tại (tối đa 50, chưa đọc trước)."""
    _require_auth()
    user = frappe.session.user
    _ensure_source_app_column()
    rows = frappe.db.sql(
        """
        SELECT name, creation, notif_type, title, message,
               ref_doctype, ref_name, ref_label, sector_key, facility,
               sub_table_key, row_name, is_read, read_at, sender
        FROM "tabDP Notification"
        WHERE recipient = %(user)s
          AND (%(source_app)s = '' OR source_app = %(source_app)s)
        ORDER BY is_read ASC, creation DESC
        LIMIT 50
        """,
        {"user": user, "source_app": source_app}, as_dict=True,
    )
    unread = sum(1 for r in rows if not r.get("is_read"))
    return {
        "items": rows,
        "unread": unread,
    }


@frappe.whitelist(methods=["POST"])
def mark_read(name: str):
    """Đánh dấu một thông báo là đã đọc."""
    _require_auth()
    user = frappe.session.user
    now = _now()
    frappe.db.sql(
        """
        UPDATE "tabDP Notification"
        SET is_read = 1, read_at = %(now)s, modified = %(now)s
        WHERE name = %(name)s AND recipient = %(user)s
        """,
        {"name": name, "now": now, "user": user}
    )
    frappe.db.commit()
    return {"ok": True}


@frappe.whitelist(methods=["POST"])
def mark_all_read(source_app: str = ""):
    """Đánh dấu tất cả thông báo của user hiện tại là đã đọc."""
    _require_auth()
    user = frappe.session.user
    now = _now()
    _ensure_source_app_column()
    frappe.db.sql(
        """
        UPDATE "tabDP Notification"
        SET is_read = 1, read_at = %(now)s, modified = %(now)s
        WHERE recipient = %(user)s AND is_read = 0
          AND (%(source_app)s = '' OR source_app = %(source_app)s)
        """,
        {"now": now, "user": user, "source_app": source_app}
    )
    frappe.db.commit()
    return {"ok": True}


@frappe.whitelist(methods=["GET"])
def get_unread_count(source_app: str = ""):
    """Chỉ trả về số thông báo chưa đọc — dùng cho polling nhẹ."""
    _require_auth()
    user = frappe.session.user
    _ensure_source_app_column()
    row = frappe.db.sql(
        """
        SELECT COUNT(*) AS cnt FROM "tabDP Notification"
        WHERE recipient = %(user)s AND is_read = 0
          AND (%(source_app)s = '' OR source_app = %(source_app)s)
        """,
        {"user": user, "source_app": source_app}, as_dict=True,
    )
    return {"unread": row[0].get("cnt", 0) if row else 0}
