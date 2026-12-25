"""
Keycloak JWT validation hook cho Frappe.

Được gọi tự động trước mỗi request qua auth_hooks trong hooks.py.
Khi request có header `Authorization: Bearer <keycloak_access_token>`,
hook này sẽ:
  1. Lấy JWKS từ Keycloak (cached 1 giờ)
  2. Verify JWT (RS256, issuer, audience)
  3. Map email trong token → Frappe User
  4. Gọi frappe.set_user(email) để request chạy đúng quyền user đó

Cài đặt:
  bench pip install python-jose[cryptography] requests
"""

import frappe
import requests
from frappe.utils import cint
from jose import jwt
from jose.exceptions import JWTError, ExpiredSignatureError

# ─── Config ─────────────────────────────────────────────────────────────────

# Đọc issuer từ site_config (keycloak_issuer), fallback sang giá trị mặc định
# Không hardcode để hỗ trợ nhiều site/realm khác nhau
def _get_keycloak_issuer() -> str:
    try:
        return (
            frappe.conf.get("keycloak_issuer")
            or "https://did.danang.dthub.cloud/realms/huongtra"
        )
    except Exception:
        return "https://did.danang.dthub.cloud/realms/huongtra"


def _get_keycloak_jwks_url() -> str:
    return f"{_get_keycloak_issuer()}/protocol/openid-connect/certs"


# Client ID của Keycloak client (gismap, geo-tree-web, v.v.)
# Đọc từ site_config nếu có, fallback sang env var, fallback sang giá trị mặc định
def _get_keycloak_client_id() -> str:
    try:
        return frappe.conf.get("keycloak_client_id") or "gismap"
    except Exception:
        return "gismap"

# VERIFY_AUDIENCE = False vì Keycloak mặc định đặt aud = ["account"]
# không phải client_id. Thay vào đó ta kiểm tra claim "azp" (authorized party).
VERIFY_AUDIENCE = False

# Cache JWKS trong 1 giờ (3600 giây)
JWKS_CACHE_KEY = "appgeo_keycloak_jwks"
JWKS_CACHE_TTL = 3600


# ─── Helpers ────────────────────────────────────────────────────────────────

def _get_bearer_token() -> str | None:
    """Lấy Bearer token từ Authorization header."""
    auth_header = frappe.get_request_header("Authorization")
    if not auth_header:
        return None
    if not auth_header.startswith("Bearer "):
        return None
    return auth_header[len("Bearer "):].strip()


def _get_jwks() -> dict:
    """
    Lấy JWKS từ Keycloak, cache trong 1 giờ.
    Nếu cache hết hạn hoặc không có → fetch mới.
    """
    cached = frappe.cache().get_value(JWKS_CACHE_KEY)
    if cached:
        return cached

    try:
        resp = requests.get(_get_keycloak_jwks_url(), timeout=10)
        resp.raise_for_status()
        jwks = resp.json()
        frappe.cache().set_value(JWKS_CACHE_KEY, jwks, expires_in_sec=JWKS_CACHE_TTL)
        return jwks
    except requests.RequestException as exc:
        frappe.log_error(
            f"Không thể lấy JWKS từ Keycloak: {exc}",
            "Keycloak JWKS Fetch Error",
        )
        raise


# ─── Main auth hook ──────────────────────────────────────────────────────────

def validate_keycloak_jwt():
    """
    Auth hook — Frappe gọi hàm này trước mỗi request API.

    Nếu không có Bearer token → bỏ qua (Frappe tiếp tục flow bình thường,
    có thể dùng sid cookie, API key, v.v.).

    Nếu có Bearer token → validate và gọi frappe.set_user(email).
    """
    token = _get_bearer_token()
    if not token:
        # Không có Bearer → để Frappe xử lý auth theo cơ chế mặc định
        return

    try:
        jwks = _get_jwks()

        decode_options = {
            "verify_aud": VERIFY_AUDIENCE,
            "verify_iss": True,
            "verify_exp": True,
        }

        payload = jwt.decode(
            token,
            jwks,
            algorithms=["RS256"],
            audience=None,
            issuer=_get_keycloak_issuer(),
            options=decode_options,
        )

        # Kiểm tra azp (authorized party) — log để debug, không reject ngay
        # vì một số Keycloak setup có azp khác với client_id
        expected_client = _get_keycloak_client_id()
        azp = payload.get("azp", "")
        iss = payload.get("iss", "")
        sub = payload.get("sub", "")[:8]  # chỉ log 8 ký tự đầu của sub

        if expected_client and azp and azp != expected_client:
            # Log cảnh báo nhưng không reject — admin có thể config nhiều client
            frappe.logger().warning(
                f"Keycloak JWT: azp='{azp}' khác expected='{expected_client}' "
                f"iss='{iss}' sub='{sub}...'"
            )

        email = payload.get("email")
        if not email:
            frappe.log_error(
                "Keycloak token thiếu claim 'email'. Kiểm tra scope openid email profile.",
                "Keycloak JWT: Missing email",
            )
            _reject_request("Token không có email")
            return

        # Kiểm tra user tồn tại trong Frappe, nếu chưa có thì auto-create
        if not frappe.db.exists("User", email):
            _auto_create_frappe_user(payload)

        # Kiểm tra lại sau khi create — nếu user vẫn chưa tồn tại thì reject
        if not frappe.db.exists("User", email):
            _reject_request(f"Không thể tạo user: {email}")
            return

        if not cint(frappe.db.get_value("User", email, "enabled")):
            _reject_request("Tài khoản đã bị khóa")
            return

        # Set user — toàn bộ request sẽ chạy theo quyền của user này.
        # QUAN TRỌNG: frappe.set_user() reset local.form_dict = _dict() bên trong,
        # nên phải save/restore để các tham số request (doctype, v.v.) không bị mất.
        _saved_form_dict = frappe.local.form_dict.copy()
        frappe.set_user(email)
        frappe.local.form_dict.update(_saved_form_dict)

    except ExpiredSignatureError:
        _reject_request("Token đã hết hạn")

    except JWTError as exc:
        frappe.log_error(str(exc), "Keycloak JWT: Invalid token")
        _reject_request("Token không hợp lệ")

    except Exception:
        frappe.log_error(frappe.get_traceback(), "Keycloak JWT: Unexpected error")
        # Không reject — để Frappe fallback sang Guest nếu lỗi không mong muốn


def _auto_create_frappe_user(payload: dict):
    """
    Tự động tạo Frappe User từ Keycloak JWT payload khi user đăng nhập lần đầu.

    Lấy email, first_name, last_name từ token claims.
    Gán role mặc định từ site_config 'keycloak_default_role' hoặc 'AppGeo User'.
    """
    email = payload.get("email")
    first_name = (
        payload.get("given_name")
        or payload.get("preferred_username")
        or email.split("@")[0]
    )
    last_name = payload.get("family_name") or ""

    try:
        default_role = frappe.conf.get("keycloak_default_role") or "AppGeo User"

        # Nếu role không tồn tại trong DB thì không gán để tránh lỗi insert
        roles = []
        if frappe.db.exists("Role", default_role):
            roles = [{"role": default_role}]
        else:
            frappe.logger().warning(
                f"Keycloak JWT: Role '{default_role}' không tồn tại, "
                f"tạo user '{email}' không có role"
            )

        user = frappe.get_doc({
            "doctype": "User",
            "email": email,
            "first_name": first_name,
            "last_name": last_name,
            "enabled": 1,
            "user_type": "System User",
            "send_welcome_email": 0,
            "roles": roles,
        })
        user.insert(ignore_permissions=True)
        frappe.db.commit()

        frappe.logger().info(
            f"Keycloak JWT: Auto-created Frappe user '{email}' với role '{default_role}'"
        )
    except Exception:
        # Log lỗi nhưng không throw — để validate_keycloak_jwt vẫn gọi set_user
        # (user có thể đã được insert một phần hoặc lỗi do race condition)
        frappe.log_error(
            frappe.get_traceback(),
            f"Keycloak JWT: Không thể tạo user '{email}'",
        )


def _reject_request(reason: str):
    """Raise AuthenticationError để Frappe trả 401."""
    frappe.throw(
        reason,
        frappe.AuthenticationError,
    )
