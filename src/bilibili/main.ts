import { BrowserWindow, ipcMain, session, type Session } from 'electron'

import {
  BilibiliError,
  getBilibiliAccount,
  getBilibiliDanmakuOptions,
  getBilibiliNavigation,
  resolveBilibiliRoom,
  sendBilibiliMessage,
} from './client'
import { subscribeBilibiliDanmaku } from './receiver'
import { bilibiliChannels, type BilibiliChatUpdate, type BilibiliConnection, type BilibiliResult } from './shared'

const LOGIN_ORIGINS = new Set([
  'https://passport.bilibili.com',
  'https://www.bilibili.com',
  'https://live.bilibili.com',
  'https://account.bilibili.com',
])

function openLoginWindow(parent: BrowserWindow, browserSession: Session): Promise<void> {
  const loginWindow = new BrowserWindow({
    parent,
    modal: true,
    width: 900,
    height: 720,
    title: '登录哔哩哔哩',
    autoHideMenuBar: true,
    webPreferences: {
      session: browserSession,
      sandbox: true,
      contextIsolation: true,
      nodeIntegration: false,
      devTools: false,
    },
  })

  loginWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  loginWindow.webContents.on('will-navigate', event => {
    if (!LOGIN_ORIGINS.has(URL.parse(event.url)?.origin ?? '')) event.preventDefault()
  })
  loginWindow.webContents.on('will-redirect', event => {
    if (event.isMainFrame && !LOGIN_ORIGINS.has(URL.parse(event.url)?.origin ?? '')) event.preventDefault()
  })

  const url = new URL('https://passport.bilibili.com/login')
  url.searchParams.set('gourl', 'https://live.bilibili.com/')
  return new Promise((resolve, reject) => {
    loginWindow.once('closed', resolve)
    loginWindow.loadURL(url.href).catch(() => {
      if (loginWindow.isDestroyed()) return
      reject(new BilibiliError('无法打开 B 站登录页，请检查网络后重试。'))
      loginWindow.destroy()
    })
  })
}

export function registerBilibiliChat(getOverlayWindow: () => BrowserWindow | null, overlayUrl: string) {
  const browserSession = session.fromPartition('persist:bilibili-live-chat')
  const overlayPage = new URL(overlayUrl).href
  browserSession.setPermissionRequestHandler((_contents, _permission, callback) => callback(false))
  browserSession.setPermissionCheckHandler(() => false)
  const connectedRooms = new WeakMap<BrowserWindow, { connection: BilibiliConnection; controller: AbortController }>()
  const connecting = new WeakMap<BrowserWindow, AbortController>()
  const watchedWindows = new WeakSet<BrowserWindow>()
  const sending = new WeakSet<BrowserWindow>()
  let isLoggingIn = false

  function publish(owner: BrowserWindow, update: BilibiliChatUpdate) {
    if (!owner.isDestroyed() && owner.webContents.getURL() === overlayPage) {
      owner.webContents.send(bilibiliChannels.update, update)
    }
  }

  function closeConnections(owner: BrowserWindow) {
    connecting.get(owner)?.abort()
    connectedRooms.get(owner)?.controller.abort()
    connectedRooms.delete(owner)
  }

  function watchWindow(owner: BrowserWindow) {
    if (watchedWindows.has(owner)) return
    watchedWindows.add(owner)
    owner.webContents.on('did-start-navigation', ({ isMainFrame, isSameDocument }) => {
      if (isMainFrame && !isSameDocument) closeConnections(owner)
    })
    owner.webContents.on('render-process-gone', () => closeConnections(owner))
    owner.once('closed', () => closeConnections(owner))
  }

  function handle<T>(channel: string, action: (owner: BrowserWindow, ...args: unknown[]) => T | Promise<T>) {
    ipcMain.handle(channel, async (event, ...args): Promise<BilibiliResult<T>> => {
      const owner = getOverlayWindow()
      const frame = event.senderFrame
      if (
        !owner ||
        owner.isDestroyed() ||
        event.sender !== owner.webContents ||
        !frame ||
        frame.frameTreeNodeId !== owner.webContents.mainFrame.frameTreeNodeId ||
        frame.url !== overlayPage
      ) {
        return { ok: false, error: '请从悬浮窗发起操作。' }
      }
      try {
        return { ok: true, value: await action(owner, ...args) }
      } catch (error) {
        return { ok: false, error: error instanceof BilibiliError ? error.message : 'B 站操作失败，请重试。' }
      }
    })
  }

  handle(bilibiliChannels.account, () => getBilibiliAccount(browserSession))
  handle(bilibiliChannels.login, async owner => {
    if (isLoggingIn) throw new BilibiliError('请在已打开的 B 站窗口中登录。')
    isLoggingIn = true
    try {
      await openLoginWindow(owner, browserSession)
      return await getBilibiliAccount(browserSession)
    } finally {
      isLoggingIn = false
    }
  })
  handle(bilibiliChannels.logout, async owner => {
    if (sending.has(owner) || isLoggingIn) throw new BilibiliError('请等待当前操作完成。')
    await browserSession.clearStorageData({ storages: ['cookies'] })
    closeConnections(owner)
    publish(owner, { type: 'connection', connection: null })
    return null
  })
  handle(bilibiliChannels.connect, async (owner, entry) => {
    if (connecting.has(owner)) throw new BilibiliError('正在连接 B 站直播间，请稍候。')
    const controller = new AbortController()
    const { signal } = controller
    connecting.set(owner, controller)
    watchWindow(owner)
    try {
      const account = await getBilibiliNavigation(browserSession, signal)
      if (!account) throw new BilibiliError('请先在「直播间」中登录 B 站。')
      const room = await resolveBilibiliRoom(browserSession, entry, signal)
      const options = await getBilibiliDanmakuOptions(browserSession, room, account, signal)
      const connection: BilibiliConnection = { room, receiving: true }
      const active = { connection, controller }

      await subscribeBilibiliDanmaku(room.id, options, signal, {
        onConnected: () => {
          connectedRooms.get(owner)?.controller.abort()
          connectedRooms.set(owner, active)
          publish(owner, { type: 'connection', connection })
        },
        onMessage: message => {
          if (connectedRooms.get(owner) === active) publish(owner, { type: 'message', message })
        },
        onDisconnected: () => {
          if (connectedRooms.get(owner) !== active) return
          connection.receiving = false
          publish(owner, { type: 'connection', connection })
        },
      })
      return room
    } catch (error) {
      controller.abort()
      throw error
    } finally {
      connecting.delete(owner)
    }
  })
  handle(bilibiliChannels.disconnect, owner => {
    closeConnections(owner)
    publish(owner, { type: 'connection', connection: null })
    return null
  })
  handle(bilibiliChannels.send, async (owner, roomId, message) => {
    const room = connectedRooms.get(owner)?.connection.room
    if (!room || room.id !== roomId) throw new BilibiliError('请先连接要发送的直播间。')
    if (sending.has(owner)) throw new BilibiliError('上一条弹幕仍在发送中。')
    sending.add(owner)
    try {
      await sendBilibiliMessage(browserSession, room, message)
      return null
    } finally {
      sending.delete(owner)
    }
  })
}
