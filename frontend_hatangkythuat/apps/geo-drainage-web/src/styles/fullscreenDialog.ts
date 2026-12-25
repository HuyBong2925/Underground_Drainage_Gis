export const FULLSCREEN_DIALOG_HEADER_HEIGHT = 'var(--header-height, 64px)'

export const fullscreenDialogRootSx = {
  '& .MuiDialog-container': {
    alignItems: 'flex-start',
  },
  '& .MuiDialog-paper': {
    position: 'fixed',
    top: FULLSCREEN_DIALOG_HEADER_HEIGHT,
    left: 0,
    right: 0,
    bottom: 0,
    margin: 0,
    width: '100vw',
    maxWidth: 'none',
    height: `calc(100dvh - ${FULLSCREEN_DIALOG_HEADER_HEIGHT})`,
    maxHeight: `calc(100dvh - ${FULLSCREEN_DIALOG_HEADER_HEIGHT})`,
    borderRadius: 0,
    display: 'flex',
    flexDirection: 'column',
    overflow: 'hidden',
  },
}

export const fullscreenDialogPaperSx = {
  position: 'fixed',
  top: FULLSCREEN_DIALOG_HEADER_HEIGHT,
  left: 0,
  right: 0,
  bottom: 0,
  margin: 0,
  width: '100vw',
  maxWidth: 'none',
  height: `calc(100dvh - ${FULLSCREEN_DIALOG_HEADER_HEIGHT})`,
  maxHeight: `calc(100dvh - ${FULLSCREEN_DIALOG_HEADER_HEIGHT})`,
  borderRadius: 0,
  display: 'flex',
  flexDirection: 'column',
  overflow: 'hidden',
}

export const fullscreenDialogBackdropSx = {
  top: FULLSCREEN_DIALOG_HEADER_HEIGHT,
  height: `calc(100dvh - ${FULLSCREEN_DIALOG_HEADER_HEIGHT})`,
}

export const fullscreenDialogTitleSx = {
  px: 3,
  py: 2,
  borderBottom: '1px solid',
  borderColor: 'divider',
  flexShrink: 0,
}

export const fullscreenDialogContentSx = {
  p: 3,
  backgroundColor: (theme: any) => theme.palette.mode === 'dark' ? 'background.default' : '#f8f9fa',
  flex: 1,
  minHeight: 0,
  overflow: 'auto',
  display: 'flex',
  flexDirection: 'column',
}

export const fullscreenDialogActionsSx = {
  px: 3,
  py: 2,
  borderTop: '1px solid',
  borderColor: 'divider',
  flexShrink: 0,
  bgcolor: 'background.paper',
}
