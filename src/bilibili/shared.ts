import type { Message } from '@laplace.live/chat-sdk'

export const bilibiliChannels = {
  account: 'bilibili:account',
  login: 'bilibili:login',
  logout: 'bilibili:logout',
  connect: 'bilibili:connect',
  disconnect: 'bilibili:disconnect',
  send: 'bilibili:send',
  update: 'bilibili:update',
} as const

export interface BilibiliAccount {
  name: string
}

export interface BilibiliRoom {
  id: number
  displayId: number
}

export interface BilibiliConnection {
  room: BilibiliRoom
  receiving: boolean
}

export type BilibiliChatUpdate =
  | { type: 'connection'; connection: BilibiliConnection | null }
  | { type: 'message'; message: Message }

export type BilibiliResult<T> = { ok: true; value: T } | { ok: false; error: string }

export interface BilibiliChatApi {
  getAccount: () => Promise<BilibiliResult<BilibiliAccount | null>>
  login: () => Promise<BilibiliResult<BilibiliAccount | null>>
  logout: () => Promise<BilibiliResult<null>>
  connect: (room: string) => Promise<BilibiliResult<BilibiliRoom>>
  disconnect: () => Promise<BilibiliResult<null>>
  send: (roomId: number, message: string) => Promise<BilibiliResult<null>>
  onUpdate: (callback: (update: BilibiliChatUpdate) => void) => () => void
}
