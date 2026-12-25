import requests
import json
import subprocess
import time

# 1. Cấu hình Frappe API
FRAPPE_URL = "http://localhost:8000" # Thay bằng URL site của bạn
API_KEY = "b3ff33e8700c3be"       # Thay bằng API Key của user
API_SECRET = "9b92584a52f7bd8" # Thay bằng API Secret của user

HEADERS = {
    "Authorization": f"token {API_KEY}:{API_SECRET}",
    "Content-Type": "application/json",
    "Accept": "application/json"
}

def load_wards_data_from_js(js_file_path: str):
    # Chạy JS trong sandbox, rồi in ra JSON để Python parse
    node_code = r"""
const fs = require('fs');
const vm = require('vm');

const jsPath = process.argv[1];
const code = fs.readFileSync(jsPath, 'utf8') + '\nmodule.exports = wardsData;';

const sandbox = { module: { exports: null } };
vm.createContext(sandbox);
vm.runInContext(code, sandbox);

console.log(JSON.stringify(sandbox.module.exports));
"""
    output = subprocess.check_output(
        ["node", "-e", node_code, js_file_path],
        text=True
    )
    return json.loads(output)

# 2. Chuẩn bị dữ liệu (Dịch từ mảng JS cũ sang Python List/Dict)
# Trong thực tế, bạn có thể đọc mảng này từ file JSON thay vì hardcode
wards_data = load_wards_data_from_js(
    "/home/App-Geo-DTG/bimspace-bench/apps/appgeo/appgeo/tileset_3d_management/seed-phuongxa.js"
)

def seed_administrative_units():
    print(f"Bắt đầu seed {len(wards_data)} administrative units lên Frappe...")
    
    api_endpoint = f"{FRAPPE_URL}/api/resource/Administrative Unit"
    success_count = 0
    error_count = 0

    for index, item in enumerate(wards_data):
        # Trích xuất một unit_name tạm từ path (VD: lấy '20443' từ 'wards/20443/tileset.json')
        # Vì unit_name là trường mandatory (theo thứ tự field_order bạn gửi)
        extracted_unit_name = f"Ward {item['path'].split('/')[1]}" if '/' in item['path'] else f"Unit {index}"

        # 3. Chuẩn bị Payload
        # Chú ý: truyền 'geometry' dạng string vào trường 'geojson_data'
        payload = {
            "unit_name": extracted_unit_name,
            "tileset_path": "cities/danang/"+item["path"],
            "geojson_data": item["geometry"] 
        }

        try:
            # 4. Gửi POST request để tạo record mới
            response = requests.post(api_endpoint, headers=HEADERS, json=payload)
            
            if response.status_code == 200:
                success_count += 1
                print(f"[{success_count}/{len(wards_data)}] Tạo thành công: {item['path']}")
            else:
                error_count += 1
                print(f"[LỖI] Tạo thất bại {item['path']}. Status: {response.status_code}, Chi tiết: {response.text}")
                
        except requests.exceptions.RequestException as e:
            error_count += 1
            print(f"[NGOẠI LỆ] Lỗi kết nối khi gửi {item['path']}: {e}")
            
        # Thêm sleep nhỏ để tránh spam request làm sập server local nếu data quá lớn
        time.sleep(0.05) 

    print("="*40)
    print(f"Hoàn thành Seeding!")
    print(f"Thành công: {success_count} | Thất bại: {error_count}")

if __name__ == "__main__":
    seed_administrative_units()