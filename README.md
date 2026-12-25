# Underground Drainage & Urban Infrastructure GIS Platform (`AppGeo`)

> Nền tảng **GIS 2D/3D Quản lý Hạ tầng Kỹ thuật Đô thị & Thoát nước Ngầm** (Cống ngầm / Lưu vực ngập úng, Chiếu sáng công cộng, Cây xanh đô thị & 3D Tileset), xây dựng theo kiến trúc **Turborepo Monorepo (Next.js 14 + TypeScript)** kết hợp **Frappe v16 Geospatial Backend** và **Keycloak SSO**.

[![Backend](https://img.shields.io/badge/Backend-Frappe%20v16%20%7C%20Python%203.14-0089FF?logo=python&logoColor=white)](#tech-stack)
[![Frontend](https://img.shields.io/badge/Frontend-Next.js%2014%20%7C%20TypeScript%20%7C%20Turborepo-000000?logo=nextdotjs&logoColor=white)](#tech-stack)
[![GIS & 3D](https://img.shields.io/badge/GIS%20%26%203D-CesiumJS%20%7C%20Leaflet%20%7C%20Mapbox%20%7C%20GeoJSON-2E7D32)](#tech-stack)
[![License](https://img.shields.io/badge/License-MIT-blue)](#license)

---

## 1. Tổng quan dự án (Executive Summary)

**Underground Drainage & Urban Infrastructure GIS Platform** là hệ thống số hóa, giám sát không gian 2D/3D và điều hành bảo trì hạ tầng kỹ thuật đô thị, tập trung trọng tâm vào **hệ thống thoát nước / công trình ngầm** cùng các lớp hạ tầng đồng bộ (**chiếu sáng công cộng**, **cây xanh đô thị**, **mô hình 3D Tileset** và **Data Platform**).

Hệ thống hỗ trợ trọn vòng đời vận hành hạ tầng ngoài hiện trường:
- **Bản đồ GIS 2D/3D đa lớp:** Quản lý mạng lưới tuyến cống, hố ga, lưu vực thoát nước (`catchment_zone`, `drainage_subzone`), điểm ngập úng (`flood_event`), cột đèn và cây xanh trực tiếp trên **Leaflet / Mapbox GL** và **CesiumJS / Resium 3D**.
- **Vận hành & Bảo trì khép kín:** Kiểm tra hiện trường (`Inspection`) → Ghi nhận sự cố (`Incident` / `Flood Event`) → Lệnh công tác (`Work Order`) → Nhật ký thi công trước/sau (`Work Log` + ảnh hiện trường) → Nghiệm thu (`Acceptance`).
- **Tích hợp GeoJSON & 3D Model:** Tích hợp công cụ biên tập/trực quan hóa GeoJSON (`geojson_data`), xem mô hình 3D (`@google/model-viewer`, Cesium 3D Tileset) và xuất/nhập dữ liệu Excel (`ExcelJS`, `xlsx`).

---

## 2. Điểm nhấn kỹ thuật (Engineering Highlights)

- **Multi-App Turborepo Monorepo (`pnpm` workspaces):** Tổ chức 3 ứng dụng web chuyên biệt (`geo-drainage-web`, `geo-lights-web`, `geo-tree-web`) dùng chung **10 internal packages** (`@geo/api-client`, `@geo/auth`, `@geo/authorization`, `@geo/config`, `@geo/constants`, `@geo/layout`, `@geo/theme`, `@geo/types`, `@geo/ui`, `@geo/utils`) giúp tái sử dụng triệt để UI, auth, phân quyền và GIS utilities.
- **Dual 2D/3D Geospatial Visualization:** Kết hợp **Leaflet + Leaflet-Draw** / **Mapbox GL** cho biên tập hình học 2D (tuyến ống, vùng lưu vực, ranh giới ngập) và **CesiumJS + Resium + 3D Tilesets** cho trực quan hóa công trình ngầm & không gian đô thị 3D.
- **Enterprise Domain Modeling trên Frappe v16:** Thiết kế **134 DocTypes** và **381 `@frappe.whitelist` API endpoints** chia rõ 6 domain module:
  - `underground_infrastructure`: tài sản ngầm, thông số kỹ thuật, lớp GIS động, lưu vực, nhật ký trạm bơm, sự cố ngập úng, lệnh công tác & nghiệm thu.
  - `streetlight_management`: tài sản chiếu sáng, trạng thái điện, kiểm tra, sự cố & nghiệm thu.
  - `tree_management`: danh mục loài/nhóm cây, độ nghiêng/sâu bệnh, kế hoạch cắt tỉa & xử lý sự cố.
  - `tileset_3d_management`: quản lý đơn vị hành chính & nguồn 3D Tileset.
  - `dataplatform__manager`: phân quyền theo lĩnh vực (sector), import batch, dashboard chart & open data.
  - `common_management`: dự án, tuyến đường, khu vực, đơn vị và tệp đính kèm dùng chung.
- **Authentication, Storage & Deployment Ready:** Xác thực **Keycloak SSO + NextAuth**, lưu trữ ảnh hiện trường/3D assets qua **S3 / MinIO (`@aws-sdk/client-s3`)**, validation bằng **Zod + React Hook Form**, testing bằng **Vitest**, và đóng gói sẵn **Docker Compose** (`infra/docker/`).

---

## 3. Kiến trúc hệ thống (System Architecture)

```mermaid
flowchart TB
    subgraph MONO["Frontend Monorepo (Turborepo + pnpm + Next.js 14 + TypeScript)"]
        DRAIN["geo-drainage-web (:4003)\nThoát nước & Công trình ngầm"]
        LIGHT["geo-lights-web (:4005)\nChiếu sáng công cộng"]
        TREE["geo-tree-web (:4002)\nCây xanh đô thị"]
        PKGS["10 Shared Workspace Packages\n@geo/ui | @geo/auth | @geo/authorization\n@geo/api-client | @geo/layout | @geo/types ..."]
        DRAIN --> PKGS
        LIGHT --> PKGS
        TREE --> PKGS
    end

    subgraph GIS3D["Spatial & 3D Layer"]
        L2D["2D GIS: Leaflet + Leaflet-Draw + Mapbox GL"]
        L3D["3D GIS: CesiumJS + Resium + Model Viewer"]
        GEO["GeoJSON Tooling (geojson_data)"]
    end

    subgraph BE["Backend Platform — AppGeo (Frappe v16 / Python 3.14)"]
        API["381 Whitelisted REST APIs & Auth/Keycloak"]
        MODS["6 Domain Modules (134 DocTypes)\nunderground_infrastructure | streetlight_management\ntree_management | tileset_3d_management\ndataplatform__manager | common_management"]
        API --> MODS
    end

    subgraph STORAGE["Storage & Infra"]
        DB["MariaDB / Redis (Frappe)"]
        S3["MinIO / S3 (Images & 3D Assets)"]
        DOCKER["Docker Compose (infra/docker)"]
    end

    MONO --> GIS3D
    PKGS -->|REST JSON / SSO| API
    MODS --> DB
    MONO -->|Presigned / SDK| S3
```

---

## 4. Quy mô mã nguồn (Codebase Metrics)

| Thành phần | Quy mô đo từ source |
|---|---|
| **Backend Python (`appgeo`)** | **460** file `.py`, **134 DocTypes**, **381** `@frappe.whitelist` API endpoints, **6** domain modules |
| **Frontend Monorepo (`frontend_hatangkythuat`)** | **1.231** file `.ts/.tsx/.js/.jsx`, **3** Next.js 14 apps, **10** shared `@geo/*` workspace packages |
| **GeoJSON Workbench (`geojson_data`)** | Tích hợp công cụ trực quan hóa & biên tập dữ liệu GeoJSON + cấu hình Nginx |
| **DevOps / Infra** | `Dockerfile.web`, `Dockerfile.api`, `docker-compose.yml`, `docker-compose.apps.yml`, `deploy.sh` |

---

## 5. Tech Stack

| Layer | Technologies |
|---|---|
| **Frontend Monorepo** | Next.js 14, React 18, TypeScript 5.9, Turborepo 2.3, pnpm Workspaces |
| **UI & State** | Material UI (MUI v5/v7), Tailwind CSS, Zustand 5, React Hook Form + Zod, Recharts, Monaco Editor |
| **GIS & 3D** | CesiumJS, Resium, Leaflet, Leaflet-Draw, Mapbox GL JS, `@google/model-viewer`, GeoJSON |
| **Backend** | Python 3.14, Frappe Framework v16, Ruff linter |
| **Auth & Storage** | Keycloak JS, NextAuth v4, AWS SDK S3 / MinIO, ExcelJS / SheetJS (`xlsx`) |
| **Testing & Infra** | Vitest, Docker / Docker Compose, Nginx |

---

## 6. Cấu trúc thư mục (Repository Structure)

```text
cong-ngam/
├── appgeo/                                # Frappe v16 Geospatial Backend
│   ├── appgeo/
│   │   ├── underground_infrastructure/    # Cống ngầm, lưu vực, ngập úng, trạm bơm, bảo trì
│   │   ├── streetlight_management/        # Chiếu sáng công cộng & sự cố điện
│   │   ├── tree_management/               # Cây xanh đô thị, kiểm tra & cắt tỉa
│   │   ├── tileset_3d_management/         # Quản lý 3D Tileset & đơn vị hành chính
│   │   ├── dataplatform__manager/         # Data Platform, phân quyền sector, import batch
│   │   ├── common_management/             # Dự án, khu vực, tuyến đường, đính kèm
│   │   ├── api/ & auth/                   # REST APIs & xác thực
│   │   └── patches/ & fixtures/           # Migrations & seed data
│   └── pyproject.toml
├── frontend_hatangkythuat/                # Turborepo Next.js 14 Monorepo
│   ├── apps/
│   │   ├── geo-drainage-web/              # Web App Thoát nước & Công trình ngầm (:4003)
│   │   ├── geo-lights-web/                # Web App Chiếu sáng đô thị (:4005)
│   │   └── geo-tree-web/                  # Web App Cây xanh đô thị (:4002)
│   ├── packages/                          # 10 shared workspace packages (@geo/*)
│   ├── infra/docker/                      # Dockerfiles & docker-compose configs
│   ├── turbo.json & pnpm-workspace.yaml
│   └── deploy.sh
└── geojson_data/                          # GeoJSON visualization & editing toolkit
```

---

## 7. Hướng dẫn chạy cục bộ (Local Setup)

### Backend (`appgeo` — Frappe Bench)

```bash
cd $PATH_TO_YOUR_BENCH
bench get-app <repo-url> --subdirectory appgeo
bench --site <your-site> install-app appgeo
bench --site <your-site> migrate
bench start
```

### Frontend Monorepo (`frontend_hatangkythuat`)

```bash
cd frontend_hatangkythuat
# Copy file môi trường mẫu cho từng app
cp apps/geo-drainage-web/.env.local.example apps/geo-drainage-web/.env.local
cp apps/geo-tree-web/.env.local.example apps/geo-tree-web/.env.local

pnpm install
pnpm dev          # Chạy đồng thời các app qua Turborepo
# hoặc chạy riêng app thoát nước:
pnpm --filter @geo/geo-drainage-web dev   # http://localhost:4003
```

### Build & Test

```bash
cd frontend_hatangkythuat
pnpm build
pnpm lint
pnpm test
```

---

## License

Backend app `appgeo` sử dụng giấy phép **MIT** (xem [`appgeo/license.txt`](./appgeo/license.txt)).
