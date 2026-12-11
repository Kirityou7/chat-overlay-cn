import { create } from 'zustand'
import { ConnectionState } from '@laplace.live/event-bridge-sdk'
import type { LaplaceEvent, Message } from '@laplace.live/chat-sdk'

import type { BilibiliChatUpdate, BilibiliConnection } from '../bilibili/shared'

type ChatEvent =
  | LaplaceEvent
  | (Message & { bilibiliDirect: true })
  | { type: 'local-message'; id: string; message: string }

interface RuntimeState {
  // Connection State
  connectionState: ConnectionState
  onlineUserCount: number | null
  bilibiliConnection: BilibiliConnection | null

  // Events
  messages: ChatEvent[]

  // Actions
  setConnectionState: (state: ConnectionState) => void
  setOnlineUserCount: (count: number | null) => void
  addMessage: (event: ChatEvent) => void
  applyBilibiliUpdate: (update: BilibiliChatUpdate) => void
  clearMessages: () => void
  clearBridgeMessages: () => void
}

const MAX_MESSAGES = 100

export const useRuntimeStore = create<RuntimeState>()((set, get) => ({
  // Default values
  connectionState: ConnectionState.DISCONNECTED,
  onlineUserCount: null,
  bilibiliConnection: null,
  messages: [],

  // Actions
  setConnectionState: connectionState => set({ connectionState }),
  setOnlineUserCount: (onlineUserCount: number | null) => set({ onlineUserCount }),
  addMessage: event =>
    set(state => {
      if (event.type === 'message') {
        if ('bilibiliDirect' in event) {
          if (state.messages.some(message => message.id === event.id)) return state
        } else if (state.bilibiliConnection?.receiving && state.bilibiliConnection.room.id === event.origin) {
          return state
        }
      }
      const newMessages = [...state.messages, event]
      // Keep only the most recent messages for performance
      if (newMessages.length > MAX_MESSAGES) {
        return { messages: newMessages.slice(-MAX_MESSAGES) }
      }
      return { messages: newMessages }
    }),
  applyBilibiliUpdate: update => {
    if (update.type === 'message') {
      const { bilibiliConnection, addMessage } = get()
      if (bilibiliConnection?.receiving && bilibiliConnection.room.id === update.message.origin) {
        addMessage({ ...update.message, bilibiliDirect: true })
      }
      return
    }
    set(state => ({
      bilibiliConnection: update.connection,
      messages:
        state.bilibiliConnection?.room.id === update.connection?.room.id
          ? state.messages
          : state.messages.filter(event => !('bilibiliDirect' in event)),
    }))
  },
  clearMessages: () => set({ messages: [] }),
  clearBridgeMessages: () =>
    set(state => ({
      messages: state.messages.filter(event => event.type === 'local-message' || 'bilibiliDirect' in event),
    })),
}))
