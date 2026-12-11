// See the Electron documentation for details on how to use preload scripts:
// https://www.electronjs.org/docs/latest/tutorial/process-model#preload-scripts

import { contextBridge, ipcRenderer } from 'electron'

import { bilibiliChannels, type BilibiliChatApi, type BilibiliChatUpdate } from './bilibili/shared'

const bilibili: BilibiliChatApi = {
  getAccount: () => ipcRenderer.invoke(bilibiliChannels.account),
  login: () => ipcRenderer.invoke(bilibiliChannels.login),
  logout: () => ipcRenderer.invoke(bilibiliChannels.logout),
  connect: room => ipcRenderer.invoke(bilibiliChannels.connect, room),
  disconnect: () => ipcRenderer.invoke(bilibiliChannels.disconnect),
  send: (roomId, message) => ipcRenderer.invoke(bilibiliChannels.send, roomId, message),
  onUpdate: callback => {
    const handler = (_event: Electron.IpcRendererEvent, update: BilibiliChatUpdate) => callback(update)
    ipcRenderer.on(bilibiliChannels.update, handler)
    return () => {
      ipcRenderer.removeListener(bilibiliChannels.update, handler)
    }
  },
}

contextBridge.exposeInMainWorld('electronAPI', {
  bilibili,
  setWindowOpacity: (opacity: number) => ipcRenderer.send('set-window-opacity', opacity),
  setAlwaysOnTop: (enabled: boolean) => ipcRenderer.send('set-always-on-top', enabled),
  setClickThrough: (enabled: boolean) => ipcRenderer.send('set-click-through', enabled),
  setClickThroughSuspended: (suspended: boolean) => ipcRenderer.send('set-click-through-suspended', suspended),
  setIgnoreMouseEvents: (ignore: boolean) => ipcRenderer.send('set-ignore-mouse-events', ignore),
  setTitleBarHeight: (height: number) => ipcRenderer.send('set-title-bar-height', height),
  notifyTitleBarHovered: () => ipcRenderer.send('title-bar-hovered'),
  onClickThroughEnabled: (callback: (enabled: boolean) => void) => {
    const handler = (_event: Electron.IpcRendererEvent, enabled: boolean) => callback(enabled)
    ipcRenderer.on('click-through-enabled', handler)

    // Return unsubscribe function
    return () => {
      ipcRenderer.removeListener('click-through-enabled', handler)
    }
  },
  getAppVersion: () => ipcRenderer.invoke('get-app-version'),
  openExternal: (url: string) => ipcRenderer.send('open-external', url),
})
