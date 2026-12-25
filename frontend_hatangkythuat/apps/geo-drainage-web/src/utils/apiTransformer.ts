interface ApiPropertyItem {
  codeProperties: string;
  defalutValue: string;
}

interface ApiResultItem {
  id: string;
  nameObject: string;
  geometry: {
    type: string;
    coordinates: unknown;
  };
  listProperties: ApiPropertyItem[];
}

interface ApiResponse {
  code: string;
  message: string;
  result: string;
}

export function transformApiToGeoJson(apiData: ApiResponse): GeoJSON.FeatureCollection {
  if (!apiData || typeof apiData.result !== 'string') {
    throw new Error('Invalid API response: expected an object with a "result" string field.');
  }

  if (apiData.code !== 'ok') {
    throw new Error(`API returned error code "${apiData.code}": ${apiData.message || 'No message'}`);
  }

  let items: ApiResultItem[];
  try {
    items = JSON.parse(apiData.result);
  } catch (e) {
    throw new Error(`Failed to parse the "result" field: ${(e as Error).message}`);
  }

  if (!Array.isArray(items)) {
    throw new Error('Invalid API response: parsed "result" is not an array.');
  }

  const features: GeoJSON.Feature[] = items.map((item) => {
    const properties: Record<string, unknown> = {
      id: item.id,
      nameObject: item.nameObject,
    };

    if (Array.isArray(item.listProperties)) {
      for (const prop of item.listProperties) {
        properties[prop.codeProperties] = prop.defalutValue;
      }
    }

    return {
      type: 'Feature',
      id: item.id,
      properties,
      geometry: item.geometry as GeoJSON.Geometry,
    };
  });

  return {
    type: 'FeatureCollection',
    features,
  };
}
