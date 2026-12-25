"""Schema helpers — tạo bảng khi bench migrate chưa chạy."""
import frappe


def ensure_facility_user_schema():
    """Tạo tabDP Facility User + DocType meta nếu chưa có."""
    try:
        ensure_can_facility_column()
    except Exception:
        pass
    row = frappe.db.sql(
        '''SELECT to_regclass('"tabDP Facility User"')''',
        as_list=True,
    )
    if row and row[0][0]:
        ensure_facility_user_can_edit_column()
        ensure_facility_user_is_leader_column()
        ensure_facility_user_editable_sub_tables_column()
        return

    frappe.db.sql(
        '''
        CREATE TABLE IF NOT EXISTS "tabDP Facility User" (
          name VARCHAR(140) PRIMARY KEY,
          creation TIMESTAMP(6),
          modified TIMESTAMP(6),
          modified_by VARCHAR(140),
          owner VARCHAR(140),
          docstatus SMALLINT NOT NULL DEFAULT 0,
          idx BIGINT NOT NULL DEFAULT 0,
          "user" VARCHAR(140),
          facility VARCHAR(140),
          sector_key VARCHAR(140),
          can_edit SMALLINT NOT NULL DEFAULT 0,
          is_leader SMALLINT NOT NULL DEFAULT 0,
          editable_sub_table_keys TEXT,
          _user_tags TEXT,
          _comments TEXT,
          _assign TEXT,
          _liked_by TEXT
        )
        '''
    )
    frappe.db.sql(
        'CREATE INDEX IF NOT EXISTS dp_fu_user ON "tabDP Facility User" ("user")'
    )
    frappe.db.sql(
        'CREATE INDEX IF NOT EXISTS dp_fu_facility ON "tabDP Facility User" (facility)'
    )
    frappe.db.sql(
        'CREATE INDEX IF NOT EXISTS dp_fu_sector ON "tabDP Facility User" (sector_key)'
    )
    frappe.db.sql(
        '''
        CREATE UNIQUE INDEX IF NOT EXISTS dp_fu_user_facility
        ON "tabDP Facility User" ("user", facility)
        '''
    )

    if not frappe.db.exists("DocType", "DP Facility User"):
        now = frappe.utils.now()
        frappe.db.sql(
            '''
            INSERT INTO "tabDocType"
              (name, creation, modified, modified_by, owner, docstatus, idx,
               module, issingle, istable, is_virtual, is_tree,
               allow_rename, allow_import, track_changes, sort_field, sort_order)
            VALUES
              ('DP Facility User', %(now)s, %(now)s, 'Administrator', 'Administrator',
               0, 0, 'Dataplatform  Manager', 0, 0, 0, 0, 0, 0, 1, 'modified', 'DESC')
            ON CONFLICT (name) DO NOTHING
            ''',
            {"now": now},
        )
        frappe.db.sql(
            '''
            INSERT INTO "tabDocPerm"
              (name, creation, modified, modified_by, owner, docstatus, idx,
               parent, parentfield, parenttype, permlevel, role,
               "read", "write", "create", "delete", "submit", "cancel",
               "amend", "report", "export", "import", "share", "print", "email")
            VALUES
              ('dp_facility_user_sm', %(now)s, %(now)s, 'Administrator', 'Administrator',
               0, 1, 'DP Facility User', 'permissions', 'DocType', 0, 'System Manager',
               1, 1, 1, 1, 0, 0, 0, 1, 1, 0, 1, 1, 1)
            ON CONFLICT (name) DO NOTHING
            ''',
            {"now": now},
        )

    frappe.db.commit()
    try:
        frappe.clear_cache(doctype="DP Facility User")
    except Exception:
        pass


def ensure_facility_user_can_edit_column():
    """Thêm cột can_edit vào tabDP Facility User nếu chưa có."""
    row = frappe.db.sql(
        '''
        SELECT 1 FROM information_schema.columns
        WHERE table_name = 'tabDP Facility User'
          AND column_name = 'can_edit'
        LIMIT 1
        ''',
        as_dict=True,
    )
    if row:
        return
    frappe.db.sql(
        '''
        ALTER TABLE "tabDP Facility User"
        ADD COLUMN IF NOT EXISTS can_edit SMALLINT NOT NULL DEFAULT 0
        '''
    )
    frappe.db.commit()


def ensure_facility_user_is_leader_column():
    """Thêm cột is_leader (lãnh đạo cơ sở) vào tabDP Facility User nếu chưa có."""
    row = frappe.db.sql(
        '''
        SELECT 1 FROM information_schema.columns
        WHERE table_name = 'tabDP Facility User'
          AND column_name = 'is_leader'
        LIMIT 1
        ''',
        as_dict=True,
    )
    if row:
        return
    frappe.db.sql(
        '''
        ALTER TABLE "tabDP Facility User"
        ADD COLUMN IF NOT EXISTS is_leader SMALLINT NOT NULL DEFAULT 0
        '''
    )
    frappe.db.commit()


def ensure_facility_user_editable_sub_tables_column():
    """Thêm cột editable_sub_table_keys (JSON array) vào tabDP Facility User."""
    row = frappe.db.sql(
        '''
        SELECT 1 FROM information_schema.columns
        WHERE table_name = 'tabDP Facility User'
          AND column_name = 'editable_sub_table_keys'
        LIMIT 1
        ''',
        as_dict=True,
    )
    if row:
        return
    frappe.db.sql(
        '''
        ALTER TABLE "tabDP Facility User"
        ADD COLUMN IF NOT EXISTS editable_sub_table_keys TEXT
        '''
    )
    frappe.db.commit()


def ensure_system_log_schema():
    """Tạo tabDP System Log + DocType meta nếu chưa có."""
    row = frappe.db.sql(
        '''SELECT to_regclass('"tabDP System Log"')''',
        as_list=True,
    )
    if row and row[0][0]:
        return

    frappe.db.sql(
        '''
        CREATE TABLE IF NOT EXISTS "tabDP System Log" (
          name VARCHAR(140) PRIMARY KEY,
          creation TIMESTAMP(6),
          modified TIMESTAMP(6),
          modified_by VARCHAR(140),
          owner VARCHAR(140),
          docstatus SMALLINT NOT NULL DEFAULT 0,
          idx BIGINT NOT NULL DEFAULT 0,
          "user" VARCHAR(140),
          full_name VARCHAR(140),
          action VARCHAR(20),
          entity_type VARCHAR(140),
          entity_id VARCHAR(140),
          entity_label VARCHAR(255),
          sector_key VARCHAR(140),
          sector_name VARCHAR(140),
          description TEXT,
          changes TEXT,
          logged_at TIMESTAMP(6),
          _user_tags TEXT,
          _comments TEXT,
          _assign TEXT,
          _liked_by TEXT
        )
        '''
    )
    frappe.db.sql(
        'CREATE INDEX IF NOT EXISTS dp_sl_logged_at ON "tabDP System Log" (logged_at DESC)'
    )
    frappe.db.sql(
        'CREATE INDEX IF NOT EXISTS dp_sl_sector ON "tabDP System Log" (sector_key)'
    )
    frappe.db.sql(
        'CREATE INDEX IF NOT EXISTS dp_sl_user ON "tabDP System Log" ("user")'
    )

    if not frappe.db.exists("DocType", "DP System Log"):
        now = frappe.utils.now()
        frappe.db.sql(
            '''
            INSERT INTO "tabDocType"
              (name, creation, modified, modified_by, owner, docstatus, idx,
               module, issingle, istable, is_virtual, is_tree,
               allow_rename, allow_import, track_changes, sort_field, sort_order)
            VALUES
              ('DP System Log', %(now)s, %(now)s, 'Administrator', 'Administrator',
               0, 0, 'Dataplatform  Manager', 0, 0, 0, 0, 0, 0, 0, 'logged_at', 'DESC')
            ON CONFLICT (name) DO NOTHING
            ''',
            {"now": now},
        )
        frappe.db.sql(
            '''
            INSERT INTO "tabDocPerm"
              (name, creation, modified, modified_by, owner, docstatus, idx,
               parent, parentfield, parenttype, permlevel, role,
               "read", "write", "create", "delete", "submit", "cancel",
               "amend", "report", "export", "import", "share", "print", "email")
            VALUES
              ('dp_system_log_sm', %(now)s, %(now)s, 'Administrator', 'Administrator',
               0, 1, 'DP System Log', 'permissions', 'DocType', 0, 'System Manager',
               1, 0, 0, 0, 0, 0, 0, 1, 1, 0, 0, 0, 0)
            ON CONFLICT (name) DO NOTHING
            ''',
            {"now": now},
        )

    frappe.db.commit()
    try:
        frappe.clear_cache(doctype="DP System Log")
    except Exception:
        pass


def ensure_can_facility_column():
    """Deprecated — cột can_facility không còn dùng. Dọn dữ liệu F-only nếu còn."""
    row = frappe.db.sql(
        '''
        SELECT 1 FROM information_schema.columns
        WHERE table_name = 'tabDP User Sector Permission'
          AND column_name = 'can_facility'
        LIMIT 1
        ''',
        as_dict=True,
    )
    if not row:
        return
    frappe.db.sql(
        '''
        DELETE FROM "tabDP User Sector Permission"
        WHERE COALESCE(can_facility, 0) = 1
          AND COALESCE(can_view, 0) = 0
          AND COALESCE(can_edit, 0) = 0
          AND COALESCE(can_admin, 0) = 0
        '''
    )
    frappe.db.commit()


def ensure_work_assignment_schema():
    """Tạo tabDP Work Assignment + DocType meta nếu chưa có."""
    row = frappe.db.sql(
        '''SELECT to_regclass('"tabDP Work Assignment"')''',
        as_list=True,
    )
    if row and row[0][0]:
        return

    frappe.db.sql(
        '''
        CREATE TABLE IF NOT EXISTS "tabDP Work Assignment" (
          name VARCHAR(140) PRIMARY KEY,
          creation TIMESTAMP(6),
          modified TIMESTAMP(6),
          modified_by VARCHAR(140),
          owner VARCHAR(140),
          docstatus SMALLINT NOT NULL DEFAULT 0,
          idx BIGINT NOT NULL DEFAULT 0,
          assignee VARCHAR(140),
          assigner VARCHAR(140),
          assignment_source VARCHAR(140),
          dedup_key VARCHAR(255),
          source_entity_type VARCHAR(140),
          source_entity_id VARCHAR(140),
          sector_key VARCHAR(140),
          sector_name VARCHAR(140),
          facility VARCHAR(140),
          facility_name VARCHAR(255),
          sub_table_key VARCHAR(140),
          sub_table_label VARCHAR(140),
          title VARCHAR(255),
          description TEXT,
          status VARCHAR(20) NOT NULL DEFAULT 'assigned',
          priority VARCHAR(20) NOT NULL DEFAULT 'normal',
          due_date DATE,
          assigned_at TIMESTAMP(6),
          completed_at TIMESTAMP(6),
          _user_tags TEXT,
          _comments TEXT,
          _assign TEXT,
          _liked_by TEXT
        )
        '''
    )
    frappe.db.sql(
        '''
        CREATE UNIQUE INDEX IF NOT EXISTS dp_wa_dedup_key
        ON "tabDP Work Assignment" (dedup_key)
        WHERE dedup_key IS NOT NULL
        '''
    )
    frappe.db.sql(
        'CREATE INDEX IF NOT EXISTS dp_wa_assignee ON "tabDP Work Assignment" (assignee)'
    )
    frappe.db.sql(
        'CREATE INDEX IF NOT EXISTS dp_wa_assigner ON "tabDP Work Assignment" (assigner)'
    )
    frappe.db.sql(
        'CREATE INDEX IF NOT EXISTS dp_wa_status ON "tabDP Work Assignment" (status)'
    )
    frappe.db.sql(
        'CREATE INDEX IF NOT EXISTS dp_wa_due_date ON "tabDP Work Assignment" (due_date)'
    )

    if not frappe.db.exists("DocType", "DP Work Assignment"):
        now = frappe.utils.now()
        frappe.db.sql(
            '''
            INSERT INTO "tabDocType"
              (name, creation, modified, modified_by, owner, docstatus, idx,
               module, issingle, istable, is_virtual, is_tree,
               allow_rename, allow_import, track_changes, sort_field, sort_order)
            VALUES
              ('DP Work Assignment', %(now)s, %(now)s, 'Administrator', 'Administrator',
               0, 0, 'Dataplatform  Manager', 0, 0, 0, 0, 0, 0, 0, 'assigned_at', 'DESC')
            ON CONFLICT (name) DO NOTHING
            ''',
            {"now": now},
        )

    frappe.db.commit()
    try:
        frappe.clear_cache(doctype="DP Work Assignment")
    except Exception:
        pass


def ensure_work_menu_read_schema():
    """Tạo tabDP Work Menu Read + DocType meta nếu chưa có."""
    row = frappe.db.sql(
        '''SELECT to_regclass('"tabDP Work Menu Read"')''',
        as_list=True,
    )
    if row and row[0][0]:
        return

    frappe.db.sql(
        '''
        CREATE TABLE IF NOT EXISTS "tabDP Work Menu Read" (
          name VARCHAR(140) PRIMARY KEY,
          creation TIMESTAMP(6),
          modified TIMESTAMP(6),
          modified_by VARCHAR(140),
          owner VARCHAR(140),
          docstatus SMALLINT NOT NULL DEFAULT 0,
          idx BIGINT NOT NULL DEFAULT 0,
          "user" VARCHAR(140),
          section VARCHAR(20),
          last_seen_at TIMESTAMP(6),
          _user_tags TEXT,
          _comments TEXT,
          _assign TEXT,
          _liked_by TEXT
        )
        '''
    )
    frappe.db.sql(
        '''
        CREATE UNIQUE INDEX IF NOT EXISTS dp_wmr_user_section
        ON "tabDP Work Menu Read" ("user", section)
        '''
    )

    if not frappe.db.exists("DocType", "DP Work Menu Read"):
        now = frappe.utils.now()
        frappe.db.sql(
            '''
            INSERT INTO "tabDocType"
              (name, creation, modified, modified_by, owner, docstatus, idx,
               module, issingle, istable, is_virtual, is_tree,
               allow_rename, allow_import, track_changes, sort_field, sort_order)
            VALUES
              ('DP Work Menu Read', %(now)s, %(now)s, 'Administrator', 'Administrator',
               0, 0, 'Dataplatform  Manager', 0, 0, 0, 0, 0, 0, 0, 'modified', 'DESC')
            ON CONFLICT (name) DO NOTHING
            ''',
            {"now": now},
        )

    frappe.db.commit()
    try:
        frappe.clear_cache(doctype="DP Work Menu Read")
    except Exception:
        pass


def ensure_facility_feedback_schema():
    """Tạo tabDP Facility Feedback + DocType meta nếu chưa có."""
    row = frappe.db.sql(
        '''SELECT to_regclass('"tabDP Facility Feedback"')''',
        as_list=True,
    )
    if row and row[0][0]:
        return

    frappe.db.sql(
        '''
        CREATE TABLE IF NOT EXISTS "tabDP Facility Feedback" (
          name VARCHAR(140) PRIMARY KEY,
          creation TIMESTAMP(6),
          modified TIMESTAMP(6),
          modified_by VARCHAR(140),
          owner VARCHAR(140),
          docstatus SMALLINT NOT NULL DEFAULT 0,
          idx BIGINT NOT NULL DEFAULT 0,
          facility VARCHAR(140),
          facility_type VARCHAR(140),
          sector_key VARCHAR(140),
          tracking_code VARCHAR(40),
          title VARCHAR(255) NOT NULL,
          content TEXT,
          category VARCHAR(140),
          status VARCHAR(30) NOT NULL DEFAULT 'pending',
          submitter_name VARCHAR(140),
          submitter_phone VARCHAR(40),
          submitter_email VARCHAR(140),
          images TEXT,
          response_note TEXT,
          responded_by VARCHAR(140),
          responded_at TIMESTAMP(6),
          _user_tags TEXT,
          _comments TEXT,
          _assign TEXT,
          _liked_by TEXT
        )
        '''
    )
    frappe.db.sql(
        'CREATE INDEX IF NOT EXISTS dp_ff_facility ON "tabDP Facility Feedback" (facility)'
    )
    frappe.db.sql(
        'CREATE INDEX IF NOT EXISTS dp_ff_facility_type ON "tabDP Facility Feedback" (facility_type)'
    )
    frappe.db.sql(
        'CREATE INDEX IF NOT EXISTS dp_ff_sector ON "tabDP Facility Feedback" (sector_key)'
    )
    frappe.db.sql(
        'CREATE INDEX IF NOT EXISTS dp_ff_status ON "tabDP Facility Feedback" (status)'
    )
    frappe.db.sql(
        '''
        CREATE UNIQUE INDEX IF NOT EXISTS dp_ff_tracking_code
        ON "tabDP Facility Feedback" (tracking_code)
        WHERE tracking_code IS NOT NULL
        '''
    )

    if not frappe.db.exists("DocType", "DP Facility Feedback"):
        now = frappe.utils.now()
        frappe.db.sql(
            '''
            INSERT INTO "tabDocType"
              (name, creation, modified, modified_by, owner, docstatus, idx,
               module, issingle, istable, is_virtual, is_tree,
               allow_rename, allow_import, track_changes, sort_field, sort_order)
            VALUES
              ('DP Facility Feedback', %(now)s, %(now)s, 'Administrator', 'Administrator',
               0, 0, 'Dataplatform  Manager', 0, 0, 0, 0, 0, 0, 1, 'creation', 'DESC')
            ON CONFLICT (name) DO NOTHING
            ''',
            {"now": now},
        )

    frappe.db.commit()
    try:
        frappe.clear_cache(doctype="DP Facility Feedback")
    except Exception:
        pass


def ensure_facility_work_schedule_schema():
    """Tạo tabDP Facility Work Schedule + DocType meta nếu chưa có."""
    row = frappe.db.sql(
        '''SELECT to_regclass('"tabDP Facility Work Schedule"')''',
        as_list=True,
    )
    if row and row[0][0]:
        return

    frappe.db.sql(
        '''
        CREATE TABLE IF NOT EXISTS "tabDP Facility Work Schedule" (
          name VARCHAR(140) PRIMARY KEY,
          creation TIMESTAMP(6),
          modified TIMESTAMP(6),
          modified_by VARCHAR(140),
          owner VARCHAR(140),
          docstatus SMALLINT NOT NULL DEFAULT 0,
          idx BIGINT NOT NULL DEFAULT 0,
          facility VARCHAR(140),
          facility_type VARCHAR(140),
          sector_key VARCHAR(140),
          weekday SMALLINT NOT NULL DEFAULT 0,
          week_start DATE,
          shift_label VARCHAR(140),
          start_time VARCHAR(8),
          end_time VARCHAR(8),
          person_name VARCHAR(140),
          person_role VARCHAR(140),
          phone VARCHAR(40),
          notes TEXT,
          sort_order INTEGER NOT NULL DEFAULT 0,
          _user_tags TEXT,
          _comments TEXT,
          _assign TEXT,
          _liked_by TEXT
        )
        '''
    )
    frappe.db.sql(
        'CREATE INDEX IF NOT EXISTS dp_fws_facility ON "tabDP Facility Work Schedule" (facility)'
    )
    frappe.db.sql(
        'CREATE INDEX IF NOT EXISTS dp_fws_week ON "tabDP Facility Work Schedule" (facility, week_start)'
    )

    if not frappe.db.exists("DocType", "DP Facility Work Schedule"):
        now = frappe.utils.now()
        frappe.db.sql(
            '''
            INSERT INTO "tabDocType"
              (name, creation, modified, modified_by, owner, docstatus, idx,
               module, issingle, istable, is_virtual, is_tree,
               allow_rename, allow_import, track_changes, sort_field, sort_order)
            VALUES
              ('DP Facility Work Schedule', %(now)s, %(now)s, 'Administrator', 'Administrator',
               0, 0, 'Dataplatform  Manager', 0, 0, 0, 0, 0, 0, 0, 'weekday', 'ASC')
            ON CONFLICT (name) DO NOTHING
            ''',
            {"now": now},
        )

    frappe.db.commit()
    try:
        frappe.clear_cache(doctype="DP Facility Work Schedule")
    except Exception:
        pass


def ensure_open_data_download_stat_schema():
    """Tạo tabDP Open Data Download Stat + DocType meta nếu chưa có."""
    row = frappe.db.sql(
        '''SELECT to_regclass('"tabDP Open Data Download Stat"')''',
        as_list=True,
    )
    if row and row[0][0]:
        return

    frappe.db.sql(
        '''
        CREATE TABLE IF NOT EXISTS "tabDP Open Data Download Stat" (
          name VARCHAR(140) PRIMARY KEY,
          creation TIMESTAMP(6),
          modified TIMESTAMP(6),
          modified_by VARCHAR(140),
          owner VARCHAR(140),
          docstatus SMALLINT NOT NULL DEFAULT 0,
          idx BIGINT NOT NULL DEFAULT 0,
          dataset_id VARCHAR(140) NOT NULL,
          download_count BIGINT NOT NULL DEFAULT 0,
          _user_tags TEXT,
          _comments TEXT,
          _assign TEXT,
          _liked_by TEXT
        )
        '''
    )
    frappe.db.sql(
        '''
        CREATE UNIQUE INDEX IF NOT EXISTS dp_odds_dataset_id
        ON "tabDP Open Data Download Stat" (dataset_id)
        '''
    )

    if not frappe.db.exists("DocType", "DP Open Data Download Stat"):
        now = frappe.utils.now()
        frappe.db.sql(
            '''
            INSERT INTO "tabDocType"
              (name, creation, modified, modified_by, owner, docstatus, idx,
               module, issingle, istable, is_virtual, is_tree,
               allow_rename, allow_import, track_changes, sort_field, sort_order)
            VALUES
              ('DP Open Data Download Stat', %(now)s, %(now)s, 'Administrator', 'Administrator',
               0, 0, 'Dataplatform  Manager', 0, 0, 0, 0, 0, 0, 0, 'modified', 'DESC')
            ON CONFLICT (name) DO NOTHING
            ''',
            {"now": now},
        )
        frappe.db.sql(
            '''
            INSERT INTO "tabDocPerm"
              (name, creation, modified, modified_by, owner, docstatus, idx,
               parent, parentfield, parenttype, permlevel, role,
               "read", "write", "create", "delete", "submit", "cancel",
               "amend", "report", "export", "import", "share", "print", "email")
            VALUES
              ('dp_odds_sm', %(now)s, %(now)s, 'Administrator', 'Administrator',
               0, 1, 'DP Open Data Download Stat', 'permissions', 'DocType', 0, 'System Manager',
               1, 1, 1, 0, 0, 0, 0, 1, 1, 0, 0, 0, 0)
            ON CONFLICT (name) DO NOTHING
            ''',
            {"now": now},
        )

    frappe.db.commit()
    try:
        frappe.clear_cache(doctype="DP Open Data Download Stat")
    except Exception:
        pass


def ensure_facility_type_entity_kind_column():
    """Thêm cột entity_kind (co_so | doi_tuong) trên tabDP Facility Type nếu chưa có."""
    row = frappe.db.sql(
        '''SELECT to_regclass('"tabDP Facility Type"')''',
        as_list=True,
    )
    if not row or not row[0][0]:
        return

    col = frappe.db.sql(
        """
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public'
          AND table_name = 'tabDP Facility Type'
          AND column_name = 'entity_kind'
        LIMIT 1
        """,
        as_list=True,
    )
    if col:
        return

    frappe.db.sql(
        '''
        ALTER TABLE "tabDP Facility Type"
        ADD COLUMN IF NOT EXISTS entity_kind VARCHAR(20) DEFAULT 'co_so'
        '''
    )
    frappe.db.sql(
        '''
        UPDATE "tabDP Facility Type"
        SET entity_kind = 'co_so'
        WHERE entity_kind IS NULL OR entity_kind = ''
        '''
    )
    frappe.db.commit()


def ensure_facility_type_allow_mapping_column():
    """Thêm cột allow_mapping (loại cơ sở được dùng làm đích ánh xạ) trên tabDP Facility Type nếu chưa có."""
    row = frappe.db.sql(
        '''SELECT to_regclass('"tabDP Facility Type"')''',
        as_list=True,
    )
    if not row or not row[0][0]:
        return

    col = frappe.db.sql(
        """
        SELECT 1 FROM information_schema.columns
        WHERE table_schema = 'public'
          AND table_name = 'tabDP Facility Type'
          AND column_name = 'allow_mapping'
        LIMIT 1
        """,
        as_list=True,
    )
    if col:
        return

    frappe.db.sql(
        '''
        ALTER TABLE "tabDP Facility Type"
        ADD COLUMN IF NOT EXISTS allow_mapping SMALLINT NOT NULL DEFAULT 0
        '''
    )
    frappe.db.commit()


def ensure_open_data_api_key_agent_columns():
    """Thêm cột Agent/Master key (scope, allow-list, flags) — idempotent."""
    row = frappe.db.sql(
        '''SELECT to_regclass('"tabDP Open Data API Key"')''',
        as_list=True,
    )
    if not row or not row[0][0]:
        return

    cols = (
        ("key_scope", "VARCHAR(20) NOT NULL DEFAULT 'catalog'"),
        ("allowed_catalog_codes", "TEXT"),
        ("allowed_sectors", "TEXT"),
        ("can_query_rows", "SMALLINT NOT NULL DEFAULT 1"),
        ("can_aggregate", "SMALLINT NOT NULL DEFAULT 0"),
    )
    for col_name, col_def in cols:
        exists = frappe.db.sql(
            """
            SELECT 1 FROM information_schema.columns
            WHERE table_name = 'tabDP Open Data API Key'
              AND column_name = %s
            LIMIT 1
            """,
            (col_name,),
            as_list=True,
        )
        if exists:
            continue
        frappe.db.sql(
            f'''ALTER TABLE "tabDP Open Data API Key" ADD COLUMN IF NOT EXISTS {col_name} {col_def}'''
        )
    frappe.db.commit()


def ensure_open_data_api_key_schema():
    """Tạo tabDP Open Data API Key + DocType meta nếu chưa có."""
    row = frappe.db.sql(
        '''SELECT to_regclass('"tabDP Open Data API Key"')''',
        as_list=True,
    )
    if not (row and row[0][0]):
        frappe.db.sql(
            '''
            CREATE TABLE IF NOT EXISTS "tabDP Open Data API Key" (
              name VARCHAR(140) PRIMARY KEY,
              creation TIMESTAMP(6),
              modified TIMESTAMP(6),
              modified_by VARCHAR(140),
              owner VARCHAR(140),
              docstatus SMALLINT NOT NULL DEFAULT 0,
              idx BIGINT NOT NULL DEFAULT 0,
              catalog_code VARCHAR(40) NOT NULL,
              facility_type VARCHAR(140) NOT NULL,
              sector_key VARCHAR(140),
              integration_name VARCHAR(200) NOT NULL,
              key_prefix VARCHAR(20) NOT NULL,
              key_suffix VARCHAR(8) NOT NULL,
              key_hash VARCHAR(128) NOT NULL,
              status VARCHAR(20) NOT NULL DEFAULT 'Active',
              expires_on DATE,
              last_used_at TIMESTAMP(6),
              revoked_at TIMESTAMP(6),
              created_by_user VARCHAR(140),
              key_scope VARCHAR(20) NOT NULL DEFAULT 'catalog',
              allowed_catalog_codes TEXT,
              allowed_sectors TEXT,
              can_query_rows SMALLINT NOT NULL DEFAULT 1,
              can_aggregate SMALLINT NOT NULL DEFAULT 0,
              _user_tags TEXT,
              _comments TEXT,
              _assign TEXT,
              _liked_by TEXT
            )
            '''
        )
        frappe.db.sql(
            '''
            CREATE INDEX IF NOT EXISTS dp_odak_catalog_facility
            ON "tabDP Open Data API Key" (catalog_code, facility_type)
            '''
        )
        frappe.db.sql(
            '''
            CREATE INDEX IF NOT EXISTS dp_odak_key_hash
            ON "tabDP Open Data API Key" (key_hash)
            '''
        )

        if not frappe.db.exists("DocType", "DP Open Data API Key"):
            now = frappe.utils.now()
            frappe.db.sql(
                '''
                INSERT INTO "tabDocType"
                  (name, creation, modified, modified_by, owner, docstatus, idx,
                   module, issingle, istable, is_virtual, is_tree,
                   allow_rename, allow_import, track_changes, sort_field, sort_order)
                VALUES
                  ('DP Open Data API Key', %(now)s, %(now)s, 'Administrator', 'Administrator',
                   0, 0, 'Dataplatform  Manager', 0, 0, 0, 0, 0, 0, 0, 'modified', 'DESC')
                ON CONFLICT (name) DO NOTHING
                ''',
                {"now": now},
            )
            frappe.db.sql(
                '''
                INSERT INTO "tabDocPerm"
                  (name, creation, modified, modified_by, owner, docstatus, idx,
                   parent, parentfield, parenttype, permlevel, role,
                   "read", "write", "create", "delete", "submit", "cancel",
                   "amend", "report", "export", "import", "share", "print", "email")
                VALUES
                  ('dp_odak_sm', %(now)s, %(now)s, 'Administrator', 'Administrator',
                   0, 1, 'DP Open Data API Key', 'permissions', 'DocType', 0, 'System Manager',
                   1, 1, 1, 0, 0, 0, 0, 1, 1, 0, 0, 0, 0)
                ON CONFLICT (name) DO NOTHING
                ''',
                {"now": now},
            )

        frappe.db.commit()
        try:
            frappe.clear_cache(doctype="DP Open Data API Key")
        except Exception:
            pass

    ensure_open_data_api_key_agent_columns()


def ensure_data_provider_schema():
    """Tạo tabDP Data Provider + DocType meta nếu chưa có (Đơn vị cung cấp dữ liệu — nhập động từ admin)."""
    row = frappe.db.sql(
        '''SELECT to_regclass('"tabDP Data Provider"')''',
        as_list=True,
    )
    if row and row[0][0]:
        return

    frappe.db.sql(
        '''
        CREATE TABLE IF NOT EXISTS "tabDP Data Provider" (
          name VARCHAR(140) PRIMARY KEY,
          creation TIMESTAMP(6),
          modified TIMESTAMP(6),
          modified_by VARCHAR(140),
          owner VARCHAR(140),
          docstatus SMALLINT NOT NULL DEFAULT 0,
          idx BIGINT NOT NULL DEFAULT 0,
          unit_key VARCHAR(140) NOT NULL,
          unit_name VARCHAR(140) NOT NULL,
          description TEXT,
          order_idx INTEGER NOT NULL DEFAULT 0,
          is_active SMALLINT NOT NULL DEFAULT 1,
          _user_tags TEXT,
          _comments TEXT,
          _assign TEXT,
          _liked_by TEXT
        )
        '''
    )
    frappe.db.sql(
        'CREATE UNIQUE INDEX IF NOT EXISTS dp_dp_unit_key ON "tabDP Data Provider" (unit_key)'
    )
    frappe.db.sql(
        'CREATE UNIQUE INDEX IF NOT EXISTS dp_dp_unit_name ON "tabDP Data Provider" (unit_name)'
    )

    if not frappe.db.exists("DocType", "DP Data Provider"):
        now = frappe.utils.now()
        frappe.db.sql(
            '''
            INSERT INTO "tabDocType"
              (name, creation, modified, modified_by, owner, docstatus, idx,
               module, issingle, istable, is_virtual, is_tree,
               allow_rename, allow_import, track_changes, sort_field, sort_order)
            VALUES
              ('DP Data Provider', %(now)s, %(now)s, 'Administrator', 'Administrator',
               0, 0, 'Dataplatform  Manager', 0, 0, 0, 0, 0, 0, 1, 'order_idx', 'ASC')
            ON CONFLICT (name) DO NOTHING
            ''',
            {"now": now},
        )
        frappe.db.sql(
            '''
            INSERT INTO "tabDocPerm"
              (name, creation, modified, modified_by, owner, docstatus, idx,
               parent, parentfield, parenttype, permlevel, role,
               "read", "write", "create", "delete", "submit", "cancel",
               "amend", "report", "export", "import", "share", "print", "email")
            VALUES
              ('dp_data_provider_sm', %(now)s, %(now)s, 'Administrator', 'Administrator',
               0, 1, 'DP Data Provider', 'permissions', 'DocType', 0, 'System Manager',
               1, 1, 1, 1, 0, 0, 0, 1, 1, 0, 1, 1, 1)
            ON CONFLICT (name) DO NOTHING
            ''',
            {"now": now},
        )

    frappe.db.commit()
    try:
        frappe.clear_cache(doctype="DP Data Provider")
    except Exception:
        pass


def ensure_import_batch_schema():
    """Tạo tabDP Import Batch + DocType meta nếu chưa có (nhật ký lô nhập liệu)."""
    row = frappe.db.sql(
        '''SELECT to_regclass('"tabDP Import Batch"')''',
        as_list=True,
    )
    if row and row[0][0]:
        return

    frappe.db.sql(
        '''
        CREATE TABLE IF NOT EXISTS "tabDP Import Batch" (
          name VARCHAR(140) PRIMARY KEY,
          creation TIMESTAMP(6),
          modified TIMESTAMP(6),
          modified_by VARCHAR(140),
          owner VARCHAR(140),
          docstatus SMALLINT NOT NULL DEFAULT 0,
          idx BIGINT NOT NULL DEFAULT 0,
          sector VARCHAR(140),
          facility_type VARCHAR(140),
          provider_unit VARCHAR(140),
          provider_unit_label VARCHAR(140),
          report_period VARCHAR(20),
          share_scope VARCHAR(20) NOT NULL DEFAULT 'system',
          import_mode VARCHAR(20) NOT NULL DEFAULT 'overwrite',
          total_rows INTEGER NOT NULL DEFAULT 0,
          created_count INTEGER NOT NULL DEFAULT 0,
          updated_count INTEGER NOT NULL DEFAULT 0,
          error_count INTEGER NOT NULL DEFAULT 0,
          status VARCHAR(20) NOT NULL DEFAULT 'completed',
          imported_by VARCHAR(140),
          _user_tags TEXT,
          _comments TEXT,
          _assign TEXT,
          _liked_by TEXT
        )
        '''
    )
    frappe.db.sql(
        'CREATE INDEX IF NOT EXISTS dp_ib_provider ON "tabDP Import Batch" (provider_unit)'
    )
    frappe.db.sql(
        'CREATE INDEX IF NOT EXISTS dp_ib_period ON "tabDP Import Batch" (report_period)'
    )
    frappe.db.sql(
        'CREATE INDEX IF NOT EXISTS dp_ib_imported_by ON "tabDP Import Batch" (imported_by)'
    )

    if not frappe.db.exists("DocType", "DP Import Batch"):
        now = frappe.utils.now()
        frappe.db.sql(
            '''
            INSERT INTO "tabDocType"
              (name, creation, modified, modified_by, owner, docstatus, idx,
               module, issingle, istable, is_virtual, is_tree,
               allow_rename, allow_import, track_changes, sort_field, sort_order)
            VALUES
              ('DP Import Batch', %(now)s, %(now)s, 'Administrator', 'Administrator',
               0, 0, 'Dataplatform  Manager', 0, 0, 0, 0, 0, 0, 0, 'modified', 'DESC')
            ON CONFLICT (name) DO NOTHING
            ''',
            {"now": now},
        )
        frappe.db.sql(
            '''
            INSERT INTO "tabDocPerm"
              (name, creation, modified, modified_by, owner, docstatus, idx,
               parent, parentfield, parenttype, permlevel, role,
               "read", "write", "create", "delete", "submit", "cancel",
               "amend", "report", "export", "import", "share", "print", "email")
            VALUES
              ('dp_import_batch_sm', %(now)s, %(now)s, 'Administrator', 'Administrator',
               0, 1, 'DP Import Batch', 'permissions', 'DocType', 0, 'System Manager',
               1, 0, 0, 0, 0, 0, 0, 1, 1, 0, 0, 1, 0)
            ON CONFLICT (name) DO NOTHING
            ''',
            {"now": now},
        )

    frappe.db.commit()
    try:
        frappe.clear_cache(doctype="DP Import Batch")
    except Exception:
        pass


def ensure_facility_provider_columns():
    """Thêm cột provider_unit / report_period / share_scope trên tabDP Facility nếu chưa có.

    Metadata lô nhập (Đơn vị cung cấp / Kỳ báo cáo / Phạm vi chia sẻ) — stamp khi import.
    """
    row = frappe.db.sql(
        '''SELECT to_regclass('"tabDP Facility"')''',
        as_list=True,
    )
    if not row or not row[0][0]:
        return

    cols = (
        ("provider_unit", "VARCHAR(140)"),
        ("report_period", "VARCHAR(20)"),
        ("share_scope", "VARCHAR(20) NOT NULL DEFAULT 'system'"),
    )
    added_any = False
    for col_name, col_def in cols:
        exists = frappe.db.sql(
            """
            SELECT 1 FROM information_schema.columns
            WHERE table_name = 'tabDP Facility'
              AND column_name = %s
            LIMIT 1
            """,
            (col_name,),
            as_list=True,
        )
        if exists:
            continue
        frappe.db.sql(
            f'''ALTER TABLE "tabDP Facility" ADD COLUMN IF NOT EXISTS {col_name} {col_def}'''
        )
        added_any = True

    if added_any:
        frappe.db.sql(
            'CREATE INDEX IF NOT EXISTS dp_f_provider_unit ON "tabDP Facility" (provider_unit)'
        )
        frappe.db.sql(
            'CREATE INDEX IF NOT EXISTS dp_f_report_period ON "tabDP Facility" (report_period)'
        )
        frappe.db.commit()
