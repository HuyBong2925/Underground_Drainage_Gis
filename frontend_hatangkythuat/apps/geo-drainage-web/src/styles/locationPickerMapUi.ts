export const locationPickerMapRootSx = {
  position: 'relative',
  width: '100%',
  height: '100%',
  '& .cesium-viewer-bottom': { display: 'none' },
  '& .cesium-credit-overlay': { display: 'none' },
  '& .cesium-credit-logoContainer': { display: 'none' },
  '& .cesium-viewer-toolbar': { display: 'none' },
  '& .cesium-widget-credits': { display: 'none' },
}

export const locationPickerModeToggleSx = {
  bgcolor: (theme: any) => theme.palette.mode === 'dark' ? 'background.paper' : '#fff',
  borderRadius: '10px',
  boxShadow: '0 2px 8px rgba(16, 24, 40, 0.08)',
  border: (theme: any) => `1px solid ${theme.palette.divider}`,
}

export const locationPickerModeButtonSx = {
  minWidth: 54,
  height: 34,
  textTransform: 'none',
  fontWeight: 700,
  fontSize: '0.82rem',
}

export const locationPickerZoomGroupSx = {
  position: 'absolute',
  top: 62,
  right: 16,
  zIndex: 10,
  bgcolor: (theme: any) => theme.palette.mode === 'dark' ? 'background.paper' : '#fff',
  borderRadius: '10px',
  boxShadow: '0 2px 8px rgba(16, 24, 40, 0.08)',
  border: (theme: any) => `1px solid ${theme.palette.divider}`,
  overflow: 'hidden',
  display: 'flex',
  flexDirection: 'column',
}

export const locationPickerZoomButtonSx = {
  minWidth: 36,
  width: 36,
  height: 36,
  color: (theme: any) => theme.palette.mode === 'dark' ? 'text.primary' : '#344054',
  borderRadius: 0,
}
