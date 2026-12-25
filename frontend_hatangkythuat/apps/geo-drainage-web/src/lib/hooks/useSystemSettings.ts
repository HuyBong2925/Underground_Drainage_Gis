import { useState, useEffect } from 'react';
import { drainageWebSettingsApi, type DrainageWebSettings } from '@/lib/services/drainageApi';

const DEFAULT_SETTINGS: Required<Pick<DrainageWebSettings, 'system_name' | 'default_map_lat' | 'default_map_lng' | 'default_map_zoom'>> = {
  system_name: 'Quản lý hạ tầng thoát nước',
  default_map_lat: 16.0471,
  default_map_lng: 108.2068,
  default_map_zoom: 14,
};

let cached: DrainageWebSettings | null = null;
let pending: Promise<DrainageWebSettings> | null = null;

function loadSettings(): Promise<DrainageWebSettings> {
  if (cached) return Promise.resolve(cached);
  if (!pending) {
    pending = drainageWebSettingsApi
      .getPublic()
      .then((s) => {
        cached = s;
        return s;
      })
      .catch(() => {
        pending = null;
        return {} as DrainageWebSettings;
      });
  }
  return pending;
}

/** Cấu hình chung của web (logo, tên hệ thống, vị trí bản đồ mặc định...), có fallback nếu chưa cấu hình. */
export function useSystemSettings() {
  const [settings, setSettings] = useState<DrainageWebSettings>(cached || {});
  const [loaded, setLoaded] = useState(!!cached);

  useEffect(() => {
    if (cached) return;
    loadSettings().then((s) => {
      setSettings(s);
      setLoaded(true);
    });
  }, []);

  return {
    loaded,
    systemName: settings.system_name || DEFAULT_SETTINGS.system_name,
    siteSubtitle: settings.site_subtitle || 'Quản lý hạ tầng ngầm',
    siteTitle: settings.site_title || settings.system_name || DEFAULT_SETTINGS.system_name,
    logo: settings.logo || '',
    wardName: settings.ward_name || '',
    mainTagline: settings.main_tagline || 'Quản lý toàn diện hệ thống thoát nước đô thị',
    systemDescription: settings.system_description || 'Hệ thống quản lý thoát nước & công trình thủy lợi',
    defaultMapLat: settings.default_map_lat ?? DEFAULT_SETTINGS.default_map_lat,
    defaultMapLng: settings.default_map_lng ?? DEFAULT_SETTINGS.default_map_lng,
    defaultMapZoom: settings.default_map_zoom ?? DEFAULT_SETTINGS.default_map_zoom,
  };
}
