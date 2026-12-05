import { useEffect, useRef, useState, type RefObject } from 'react'

import type { BilibiliRoom } from '../bilibili/shared'
import { useRuntimeStore } from '../store/useRuntimeStore'
import { Button } from './ui/button'
import { Input } from './ui/input'

interface ChatInputProps {
  inputRef: RefObject<HTMLInputElement | null>
  onFocusChange: (focused: boolean) => void
  room: BilibiliRoom | null
  onOpenRoom: () => void
}

export function ChatInput({ inputRef, onFocusChange, room, onOpenRoom }: ChatInputProps) {
  const addMessage = useRuntimeStore(state => state.addMessage)
  const [draft, setDraft] = useState('')
  const [isSending, setIsSending] = useState(false)
  const sendInFlight = useRef(false)
  const [feedback, setFeedback] = useState<{ room: BilibiliRoom; text: string; ok: boolean } | null>(null)
  const isComposing = useRef(false)
  const formRef = useRef<HTMLFormElement>(null)
  const message = draft.trim()

  useEffect(() => {
    const syncFocus = () => {
      const hasFocus = formRef.current?.contains(document.activeElement) ?? false
      onFocusChange(document.hasFocus() && hasFocus)
    }

    window.addEventListener('focus', syncFocus)
    window.addEventListener('blur', syncFocus)
    return () => {
      window.removeEventListener('focus', syncFocus)
      window.removeEventListener('blur', syncFocus)
    }
  }, [onFocusChange])

  async function sendOnline(target: BilibiliRoom, message: string) {
    sendInFlight.current = true
    setIsSending(true)
    setFeedback(null)
    try {
      const reply = await window.electronAPI.bilibili.send(target.id, message)
      if (reply.ok) {
        setDraft('')
        setFeedback({ room: target, text: `已发送到直播间 ${target.displayId}。`, ok: true })
      } else {
        setFeedback({ room: target, text: reply.error, ok: false })
      }
    } catch {
      setFeedback({ room: target, text: '发送结果未确认，请先在直播间查看。', ok: false })
    } finally {
      sendInFlight.current = false
      setIsSending(false)
    }
  }

  return (
    <form
      ref={formRef}
      aria-label={room ? `发送弹幕到直播间 ${room.displayId}` : '发送本地弹幕'}
      className='shrink-0 space-y-1 border-t border-fg/10 p-2'
      onFocus={() => onFocusChange(true)}
      onBlur={event => {
        if (!event.currentTarget.contains(event.relatedTarget)) onFocusChange(false)
      }}
      onSubmit={event => {
        event.preventDefault()
        if (!message || isComposing.current || sendInFlight.current) return
        inputRef.current?.focus()
        if (room) {
          void sendOnline(room, message)
          return
        }
        addMessage({ type: 'local-message', id: `local-${crypto.randomUUID()}`, message })
        setDraft('')
      }}
    >
      <div className='flex gap-2'>
        <Button
          type='button'
          variant='outline'
          className='max-w-28 shrink-0'
          title={room ? `配置直播间 ${room.displayId}` : '连接 B 站直播间'}
          disabled={isSending}
          onClick={onOpenRoom}
        >
          <span className='truncate'>{room ? `#${room.displayId}` : '直播间'}</span>
        </Button>
        <Input
          ref={inputRef}
          type='text'
          className='min-w-0 flex-1 bg-bg/60'
          aria-label={room ? '直播弹幕' : '本地弹幕'}
          placeholder={room ? '输入直播弹幕' : '输入弹幕（仅在此窗口显示）'}
          autoComplete='off'
          readOnly={isSending}
          value={draft}
          onChange={event => {
            setFeedback(null)
            setDraft(event.target.value)
          }}
          onCompositionStart={() => {
            isComposing.current = true
          }}
          onCompositionEnd={() => {
            isComposing.current = false
          }}
          onKeyDown={event => {
            if (event.key === 'Enter' && (isComposing.current || event.nativeEvent.isComposing)) {
              event.preventDefault()
            }
          }}
        />
        <Button type='submit' variant='solid' tint='accent' disabled={!message || isSending}>
          {isSending ? '发送中…' : room ? '发到 B 站' : '发送'}
        </Button>
      </div>
      {feedback && feedback.room === room && (
        <p
          role={feedback.ok ? 'status' : 'alert'}
          className={feedback.ok ? 'break-words text-xs text-fg/70' : 'break-words text-xs text-rose-300'}
        >
          {feedback.text}
        </p>
      )}
    </form>
  )
}
