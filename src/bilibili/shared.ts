export const bilibiliChannels = {
  account: 'bilibili:account',
  login: 'bilibili:login',
  logout: 'bilibili:logout',
  connect: 'bilibili:connect',
  disconnect: 'bilibili:disconnect',
  send: 'bilibili:send',
} as const

export interface BilibiliAccount {
  name: string
}

export interface BilibiliRoom {
  id: number
  displayId: number
}

export type BilibiliResult<T> = { ok: true; value: T } | { ok: false; error: string }

export interface BilibiliChatApi {
  getAccount: () => Promise<BilibiliResult<BilibiliAccount | null>>
  login: () => Promise<BilibiliResult<BilibiliAccount | null>>
  logout: () => Promise<BilibiliResult<null>>
  connect: (room: string) => Promise<BilibiliResult<BilibiliRoom>>
  disconnect: () => Promise<BilibiliResult<null>>
  send: (roomId: number, message: string) => Promise<BilibiliResult<null>>
}
