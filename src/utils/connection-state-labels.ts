import { ConnectionState } from '@laplace.live/event-bridge-sdk'

export const connectionStateLabels: Record<ConnectionState, string> = {
  [ConnectionState.DISCONNECTED]: '未连接',
  [ConnectionState.CONNECTING]: '连接中…',
  [ConnectionState.CONNECTED]: '已连接',
  [ConnectionState.RECONNECTING]: '重新连接中…',
}
