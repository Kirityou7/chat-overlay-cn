import { parseDanmuMsg, type DanmuMsgLike, type Message } from '@laplace.live/chat-sdk'
import { LiveWS, type WSOptions } from '@laplace.live/ws/server'

import { BilibiliError } from './client'

interface ReceiverHandlers {
  onConnected: () => void
  onMessage: (message: Message) => void
  onDisconnected: () => void
}

function isDanmaku(data: unknown): data is DanmuMsgLike {
  return (
    typeof data === 'object' &&
    data !== null &&
    'cmd' in data &&
    typeof data.cmd === 'string' &&
    data.cmd.split(':', 1)[0] === 'DANMU_MSG' &&
    'info' in data &&
    Array.isArray(data.info)
  )
}

export async function subscribeBilibiliDanmaku(
  roomId: number,
  options: WSOptions,
  signal: AbortSignal,
  handlers: ReceiverHandlers
): Promise<void> {
  signal.throwIfAborted()
  const live = new LiveWS(roomId, options)
  const listeners = new AbortController()
  const listenerOptions = { signal: listeners.signal }

  return new Promise((resolve, reject) => {
    let receiving = false
    let timer = setTimeout(() => lostConnection('等待 B 站弹幕服务器响应超时。'), 12_000)

    function stop() {
      clearTimeout(timer)
      listeners.abort()
      live.close()
    }

    function lostConnection(reason: string) {
      stop()
      if (receiving) handlers.onDisconnected()
      else reject(new BilibiliError(reason))
    }

    signal.addEventListener(
      'abort',
      () => {
        stop()
        if (!receiving) reject(new BilibiliError('已取消连接 B 站直播间。'))
      },
      listenerOptions
    )
    live.addEventListener('close', () => lostConnection('无法建立 B 站弹幕连接，请重试。'), listenerOptions)
    live.addEventListener(
      'heartbeat',
      () => {
        clearTimeout(timer)
        timer = setTimeout(() => lostConnection('B 站弹幕连接超时。'), 45_000)
        // The SDK sends its first heartbeat after the room join reply.
        if (receiving) return
        receiving = true
        handlers.onConnected()
        resolve()
      },
      listenerOptions
    )
    live.addEventListener(
      'msg',
      ({ data }) => {
        if (!receiving || !isDanmaku(data)) return
        let message: Message
        try {
          message = parseDanmuMsg(data, roomId, 0)
        } catch {
          // Ignore individual packets that do not match Bilibili's chat format.
          return
        }
        if (typeof message.username === 'string' && typeof message.message === 'string') {
          handlers.onMessage({ ...message, id: `bilibili:${roomId}:${message.idStr || message.id}` })
        }
      },
      listenerOptions
    )
  })
}
