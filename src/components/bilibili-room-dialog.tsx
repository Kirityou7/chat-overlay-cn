import { useEffect, useRef, useState } from 'react'

import type { BilibiliAccount, BilibiliConnection, BilibiliResult } from '../bilibili/shared'
import { useSettingsStore } from '../store/useSettingsStore'
import { Button } from './ui/button'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from './ui/dialog'
import { Input } from './ui/input'
import { Label } from './ui/label'

interface BilibiliRoomDialogProps {
  open: boolean
  connection: BilibiliConnection | null
  onClose: () => void
  onClosed: () => void
}

type RoomOperation = 'login' | 'logout' | 'connect' | 'disconnect'

export function BilibiliRoomDialog({ open, connection, onClose, onClosed }: BilibiliRoomDialogProps) {
  const savedRoom = useSettingsStore(state => state.bilibiliRoom)
  const saveRoom = useSettingsStore(state => state.setBilibiliRoom)
  const [entry, setEntry] = useState(savedRoom)
  const [account, setAccount] = useState<BilibiliAccount | null>(null)
  const [checkingAccount, setCheckingAccount] = useState(false)
  const [operation, setOperation] = useState<RoomOperation | null>(null)
  const operationInFlight = useRef(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!open) return
    let current = true
    setError('')
    setCheckingAccount(true)

    async function checkAccount() {
      try {
        const reply = await window.electronAPI.bilibili.getAccount()
        if (!current) return
        setAccount(reply.ok ? reply.value : null)
        if (!reply.ok) setError(reply.error)
      } catch {
        if (current) {
          setAccount(null)
          setError('无法确认 B 站登录状态。')
        }
      } finally {
        if (current) setCheckingAccount(false)
      }
    }
    void checkAccount()
    return () => {
      current = false
    }
  }, [open])

  async function run<T>(next: RoomOperation, action: () => Promise<BilibiliResult<T>>, onSuccess: (value: T) => void) {
    if (operationInFlight.current) return
    operationInFlight.current = true
    setOperation(next)
    setError('')
    try {
      const reply = await action()
      if (reply.ok) onSuccess(reply.value)
      else setError(reply.error)
    } catch {
      setError('B 站操作失败，请重试。')
    } finally {
      operationInFlight.current = false
      setOperation(null)
    }
  }

  const working = checkingAccount || operation !== null
  const api = window.electronAPI.bilibili

  return (
    <Dialog open={open} onOpenChange={next => !next && !operationInFlight.current && onClose()}>
      <DialogContent
        className='bg-bg/95'
        showCloseButton={!operation}
        onCloseAutoFocus={event => {
          event.preventDefault()
          onClosed()
        }}
      >
        <DialogHeader className='pr-7'>
          <DialogTitle>B 站直播间</DialogTitle>
          <DialogDescription>登录并连接直播间后，可以在悬浮窗收发弹幕。</DialogDescription>
        </DialogHeader>

        <div className='space-y-2'>
          <div className='flex flex-wrap items-center justify-between gap-2'>
            <p role='status'>
              {checkingAccount ? '正在检查登录状态…' : account ? `已登录 ${account.name}` : '未登录 B 站'}
            </p>
            {account ? (
              <Button
                type='button'
                variant='outline'
                disabled={working}
                onClick={() => void run('logout', api.logout, () => setAccount(null))}
              >
                退出登录
              </Button>
            ) : (
              <Button
                type='button'
                variant='outline'
                disabled={working}
                onClick={() =>
                  void run('login', api.login, value => {
                    setAccount(value)
                    if (!value) setError('未完成 B 站登录。')
                  })
                }
              >
                {operation === 'login' ? '等待登录…' : '登录 B 站'}
              </Button>
            )}
          </div>
          {operation === 'login' && <p className='text-fg/60'>请在 B 站页面完成登录，然后关闭登录窗口。</p>}
        </div>

        <form
          className='space-y-2'
          onSubmit={event => {
            event.preventDefault()
            if (working || !account || !entry.trim()) return
            void run(
              'connect',
              () => api.connect(entry),
              nextRoom => {
                const number = String(nextRoom.displayId)
                setEntry(number)
                saveRoom(number)
                onClose()
              }
            )
          }}
        >
          <Label htmlFor='bilibili-room'>直播间号或链接</Label>
          <Input
            id='bilibili-room'
            type='text'
            placeholder='例如 1234'
            value={entry}
            onChange={event => setEntry(event.target.value)}
            disabled={working}
          />
          {connection && (
            <p className='text-fg/60' role='status'>
              {connection.receiving
                ? `已连接直播间 ${connection.room.displayId}。`
                : `直播间 ${connection.room.displayId} 的弹幕接收已断开，请重新连接。`}
            </p>
          )}
          <div className='flex flex-wrap justify-end gap-2'>
            {connection && (
              <Button
                type='button'
                variant='outline'
                disabled={operation !== null}
                onClick={() => void run('disconnect', api.disconnect, onClose)}
              >
                断开直播间
              </Button>
            )}
            <Button type='submit' tint='accent' variant='solid' disabled={working || !account || !entry.trim()}>
              {operation === 'connect' ? '连接中…' : '连接直播间'}
            </Button>
          </div>
        </form>

        {error && (
          <p role='alert' className='break-words text-rose-300'>
            {error}
          </p>
        )}
      </DialogContent>
    </Dialog>
  )
}
