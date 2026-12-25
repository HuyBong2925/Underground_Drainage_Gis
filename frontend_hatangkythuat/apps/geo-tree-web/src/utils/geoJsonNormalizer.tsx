export function normalizeToGeoJSON(rawData: any): GeoJSON.FeatureCollection {
  let data = rawData;

  // 1. Nếu rawData truyền vào là 1 chuỗi string tổng thể, parse nó thành object trước
  if (typeof data === 'string') {
    try {
      data = JSON.parse(data);
    } catch (error) {
      console.error("Dữ liệu không phải là JSON hợp lệ:", error);
      return { type: "FeatureCollection", features: [] };
    }
  }

  // Hàm helper bọc 1 object bất kỳ thành Feature GeoJSON
  const toFeature = (item: any) => {
    if (item.type === 'Feature') return item;
    if (item.geometry) {
      const { geometry, ...props } = item;
      return { type: 'Feature', geometry: geometry, properties: props.properties || props };
    }
    return { type: 'Feature', geometry: null, properties: item };
  };

  // 2. Nếu đã là GeoJSON chuẩn
  if (data && data.type === 'FeatureCollection' && Array.isArray(data.features)) {
    return data as GeoJSON.FeatureCollection;
  }
  if (data && data.type === 'Feature') {
    return { type: "FeatureCollection", features: [data] };
  }

  // 3. Nếu là một mảng trực tiếp: [ {...}, {...} ]
  if (Array.isArray(data)) {
    return { type: "FeatureCollection", features: data.map(toFeature) };
  }

  // 4. Nếu là object bọc mảng (Ví dụ: { "result": "[...]" } như file cây_test.json)
  if (typeof data === 'object' && data !== null) {
    for (const key in data) {
      // 4.1. Trường hợp data[key] là một mảng trực tiếp (vd: { "data": [...] })
      if (Array.isArray(data[key])) {
        return { type: "FeatureCollection", features: data[key].map(toFeature) };
      }
      
      // 4.2. XỬ LÝ RIÊNG CHO FILE CỦA BẠN: data[key] là một chuỗi bắt đầu bằng "["
      if (typeof data[key] === 'string' && data[key].trim().startsWith('[')) {
        try {
          const parsedArray = JSON.parse(data[key]);
          if (Array.isArray(parsedArray)) {
            return { type: "FeatureCollection", features: parsedArray.map(toFeature) };
          }
        } catch (e) {
          console.warn(`Lỗi khi parse chuỗi json ở key "${key}":`, e);
        }
      }
    }
  }

  // Không tìm thấy dữ liệu hợp lệ
  console.warn("Không tìm thấy mảng dữ liệu nào trong file JSON này.");
  return { type: "FeatureCollection", features: [] };
}