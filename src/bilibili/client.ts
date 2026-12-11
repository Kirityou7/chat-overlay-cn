import { createHash } from 'node:crypto'
import type { Session } from 'electron'
import type { WSOptions } from '@laplace.live/ws/server'

import type { BilibiliAccount, BilibiliRoom } from './shared'

const API_ORIGIN = 'https://api.live.bilibili.com'
const LIVE_ORIGIN = 'https://live.bilibili.com'
const ACCOUNT_URL = 'https://api.bilibili.com/x/web-interface/nav'
const DEVICE_ID_URL = 'https://api.bilibili.com/x/frontend/finger/spi'
const DANMAKU_URL = `${API_ORIGIN}/xlive/web-room/v1/index/getDanmuInfo`
const SEND_URL = `${API_ORIGIN}/msg/send`
const BILIBILI_LOGIN_REQUIRED = '请在「直播间」中登录 B 站后再发送。'

interface BilibiliNavigation {
  isLogin: boolean
  uname: string
  mid?: number
  wbi_img?: { img_url?: string; sub_url?: string }
}

interface BilibiliResponse<T> {
  code: number
  message?: string
  msg?: string
  data?: T
}

export class BilibiliError extends Error {}

async function request<T>(session: Session, url: string, options?: RequestInit): Promise<BilibiliResponse<T>> {
  const isSend = options?.method === 'POST'
  const unknownResult = isSend ? '发送结果未确认，请先在直播间查看。' : '无法连接 B 站，请检查网络后重试。'
  const timeout = AbortSignal.timeout(12_000)
  let response: Response
  try {
    response = await session.fetch(url, {
      ...options,
      credentials: 'include',
      redirect: 'error',
      cache: 'no-store',
      signal: options?.signal ? AbortSignal.any([options.signal, timeout]) : timeout,
    })
  } catch {
    throw new BilibiliError(unknownResult)
  }

  if (!response.ok) {
    if (isSend && response.status === 401) throw new BilibiliError(BILIBILI_LOGIN_REQUIRED)
    const detail = isSend && response.status >= 500 ? unknownResult : 'B 站拒绝了请求。'
    throw new BilibiliError(`${detail}（HTTP ${response.status}）`)
  }

  let body: BilibiliResponse<T>
  try {
    body = await response.json()
  } catch {
    throw new BilibiliError(unknownResult)
  }
  if (!body || !Number.isInteger(body.code)) throw new BilibiliError(unknownResult)
  return body
}

function serverError(result: BilibiliResponse<unknown>, fallback: string) {
  const message = [result.message, result.msg].find(
    value => typeof value === 'string' && value.trim() && value.trim() !== '0'
  )
  return new BilibiliError(message?.trim() || `${fallback}（错误码 ${result.code}）`)
}

export async function getBilibiliNavigation(
  session: Session,
  signal?: AbortSignal
): Promise<BilibiliNavigation | null> {
  const cookies = await session.cookies.get({ url: ACCOUNT_URL, name: 'SESSDATA' })
  if (!cookies.some(cookie => cookie.value)) return null

  const result = await request<BilibiliNavigation>(session, ACCOUNT_URL, {
    referrer: 'https://www.bilibili.com/',
    signal,
  })
  if (result.code === -101 || (result.code === 0 && result.data?.isLogin === false)) return null
  if (result.code !== 0) throw serverError(result, '无法确认 B 站登录状态。')
  if (result.data?.isLogin !== true || typeof result.data.uname !== 'string' || !result.data.uname.trim()) {
    throw new BilibiliError('B 站返回了无法识别的账号信息。')
  }
  return result.data
}

export async function getBilibiliAccount(session: Session): Promise<BilibiliAccount | null> {
  const account = await getBilibiliNavigation(session)
  return account ? { name: account.uname } : null
}

export async function resolveBilibiliRoom(
  session: Session,
  entry: unknown,
  signal?: AbortSignal
): Promise<BilibiliRoom> {
  const text = typeof entry === 'string' ? entry.trim() : ''
  const url = URL.parse(text)
  const roomNumber = url?.origin === LIVE_ORIGIN ? /^\/(\d+)\/?$/.exec(url.pathname)?.[1] : text
  const id = Number(roomNumber)
  if (!roomNumber || !/^\d+$/.test(roomNumber) || !Number.isSafeInteger(id) || id <= 0) {
    throw new BilibiliError('请输入有效的 B 站直播间号或直播间链接。')
  }

  const result = await request<{ room_id: number; short_id?: number }>(
    session,
    `${API_ORIGIN}/room/v1/Room/room_init?id=${id}`,
    { referrer: `${LIVE_ORIGIN}/${id}`, signal }
  )
  if (result.code !== 0) throw serverError(result, '无法查询直播间。')
  const room = result.data
  if (!room || !Number.isSafeInteger(room.room_id) || room.room_id <= 0) {
    throw new BilibiliError('找不到该直播间。')
  }
  const shortId = room.short_id
  const displayId = shortId && Number.isSafeInteger(shortId) && shortId > 0 ? shortId : room.room_id
  return { id: room.room_id, displayId }
}

// Bilibili's WBI signature mixes the keys from the two image URLs returned by /nav.
const WBI_KEY_ORDER = [
  46, 47, 18, 2, 53, 8, 23, 32, 15, 50, 10, 31, 58, 3, 45, 35, 27, 43, 5, 49, 33, 9, 42, 19, 29, 28, 14, 39, 12, 38, 41,
  13,
]

function danmakuQuery(roomId: number, images: BilibiliNavigation['wbi_img']): string {
  const image = /\/([a-f\d]{32})\.[a-z]+$/i.exec(images?.img_url ?? '')?.[1]
  const sub = /\/([a-f\d]{32})\.[a-z]+$/i.exec(images?.sub_url ?? '')?.[1]
  if (!image || !sub) throw new BilibiliError('B 站没有返回有效的弹幕签名信息。')

  const imageKeys = image + sub
  const key = WBI_KEY_ORDER.map(index => imageKeys[index]).join('')
  const query = new URLSearchParams({ id: String(roomId), type: '0', wts: String(Math.floor(Date.now() / 1000)) })
  const signature = createHash('md5')
    .update(query.toString() + key)
    .digest('hex')
  query.set('w_rid', signature)
  return query.toString()
}

async function getBilibiliDeviceId(session: Session, signal: AbortSignal): Promise<string> {
  const cookies = await session.cookies.get({ url: DANMAKU_URL, name: 'buvid3' })
  const existing = cookies.find(cookie => cookie.value)?.value
  if (existing) return existing

  const result = await request<{ b_3?: string }>(session, DEVICE_ID_URL, {
    referrer: 'https://www.bilibili.com/',
    signal,
  })
  if (result.code !== 0) throw serverError(result, '无法获取 B 站设备标识。')
  const deviceId = result.data?.b_3
  if (typeof deviceId !== 'string' || !deviceId) throw new BilibiliError('B 站没有返回有效的设备标识。')
  signal.throwIfAborted()
  await session.cookies.set({ url: API_ORIGIN, domain: '.bilibili.com', name: 'buvid3', value: deviceId, secure: true })
  return deviceId
}

export async function getBilibiliDanmakuOptions(
  session: Session,
  room: BilibiliRoom,
  account: BilibiliNavigation,
  signal: AbortSignal
): Promise<WSOptions> {
  const uid = account.mid
  if (typeof uid !== 'number' || !Number.isSafeInteger(uid) || uid <= 0) {
    throw new BilibiliError('B 站没有返回有效的登录账号。')
  }
  const buvid = await getBilibiliDeviceId(session, signal)
  const result = await request<{ token?: string; host_list?: { host: string; wss_port: number }[] }>(
    session,
    `${DANMAKU_URL}?${danmakuQuery(room.id, account.wbi_img)}`,
    { referrer: `${LIVE_ORIGIN}/${room.displayId}`, signal }
  )
  if (result.code !== 0) throw serverError(result, '无法获取 B 站弹幕连接。')
  const hosts = result.data?.host_list
  const server =
    Array.isArray(hosts) &&
    hosts.find(
      entry =>
        typeof entry?.host === 'string' &&
        /^[\w-]+(?:\.[\w-]+)*\.bilibili\.com$/i.test(entry.host) &&
        Number.isInteger(entry.wss_port) &&
        entry.wss_port > 0 &&
        entry.wss_port <= 65535
    )
  const key = result.data?.token
  if (!server || typeof key !== 'string' || !key) throw new BilibiliError('B 站没有返回有效的弹幕服务器。')
  return { address: `wss://${server.host}:${server.wss_port}/sub`, key, uid, buvid }
}

export async function sendBilibiliMessage(session: Session, room: BilibiliRoom, input: unknown): Promise<void> {
  const message = typeof input === 'string' ? input.trim() : ''
  if (!message) throw new BilibiliError('请输入弹幕内容。')

  const cookies = await session.cookies.get({ url: SEND_URL })
  const csrf = cookies.find(cookie => cookie.name === 'bili_jct')?.value
  if (!csrf || !cookies.some(cookie => cookie.name === 'SESSDATA' && cookie.value)) {
    throw new BilibiliError(BILIBILI_LOGIN_REQUIRED)
  }

  const result = await request(session, SEND_URL, {
    method: 'POST',
    headers: { Origin: LIVE_ORIGIN },
    referrer: `${LIVE_ORIGIN}/${room.displayId}`,
    body: new URLSearchParams({
      roomid: String(room.id),
      msg: message,
      rnd: String(Math.floor(Date.now() / 1000)),
      fontsize: '25',
      color: '16777215',
      mode: '1',
      bubble: '0',
      csrf,
      csrf_token: csrf,
    }),
  })
  if (result.code === -101 || result.code === -111) throw new BilibiliError(BILIBILI_LOGIN_REQUIRED)
  if (result.code !== 0) throw serverError(result, '弹幕发送失败。')
}
