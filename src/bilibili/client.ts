import type { Session } from 'electron'

import type { BilibiliAccount, BilibiliRoom } from './shared'

const API_ORIGIN = 'https://api.live.bilibili.com'
const LIVE_ORIGIN = 'https://live.bilibili.com'
const ACCOUNT_URL = 'https://api.bilibili.com/x/web-interface/nav'
const SEND_URL = `${API_ORIGIN}/msg/send`
export const BILIBILI_LOGIN_REQUIRED = '请在「直播间」中登录 B 站后再发送。'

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
  let response: Response
  try {
    response = await session.fetch(url, {
      ...options,
      credentials: 'include',
      redirect: 'error',
      cache: 'no-store',
      signal: AbortSignal.timeout(12_000),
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

export async function getBilibiliAccount(session: Session): Promise<BilibiliAccount | null> {
  const cookies = await session.cookies.get({ url: ACCOUNT_URL, name: 'SESSDATA' })
  if (!cookies.some(cookie => cookie.value)) return null

  const result = await request<{ isLogin: boolean; uname: string }>(session, ACCOUNT_URL, {
    referrer: 'https://www.bilibili.com/',
  })
  if (result.code === -101 || (result.code === 0 && result.data?.isLogin === false)) return null
  if (result.code !== 0) throw serverError(result, '无法确认 B 站登录状态。')
  if (result.data?.isLogin !== true || typeof result.data.uname !== 'string' || !result.data.uname.trim()) {
    throw new BilibiliError('B 站返回了无法识别的账号信息。')
  }
  return { name: result.data.uname }
}

export async function resolveBilibiliRoom(session: Session, entry: unknown): Promise<BilibiliRoom> {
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
    { referrer: `${LIVE_ORIGIN}/${id}` }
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
