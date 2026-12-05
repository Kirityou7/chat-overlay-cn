import { ConnectionState, type FetcherRoom, fetchInfo } from '@laplace.live/event-bridge-sdk'
import React, { useEffect, useState } from 'react'

import { useRuntimeStore } from '../store/useRuntimeStore'
import { useSettingsStore } from '../store/useSettingsStore'
import { connectionStateLabels } from '../utils/connection-state-labels'
import { Button } from './ui/button'
import { Checkbox } from './ui/checkbox'
import { Dialog, DialogContent, DialogHeader, DialogTitle } from './ui/dialog'
import { Input } from './ui/input'
import { InputNumber } from './ui/input-number'
import { Label } from './ui/label'
import { ScrollArea } from './ui/scroll-area'
import { Slider } from './ui/slider'
import { Textarea } from './ui/textarea'

interface SettingsModalProps {
  isOpen: boolean
  onClose: () => void
}

export const SettingsModal: React.FC<SettingsModalProps> = ({ isOpen, onClose }) => {
  // Get settings from zustand store
  const {
    opacity,
    baseFontSize,
    alwaysOnTop,
    clickThrough,
    showInteractionEvents,
    showGiftFree,
    showEntryEffect,
    customCSS,
    serverHost,
    serverPort,
    serverBridgeAuthToken,
    allowedOrigins,
    setOpacity,
    setBaseFontSize,
    setAlwaysOnTop,
    setClickThrough,
    setShowInteractionEvents,
    setShowGiftFree,
    setShowEntryEffect,
    setCustomCSS,
    setServerHost,
    setServerPort,
    setServerBridgeAuthToken,
    setAllowedOrigins,
  } = useSettingsStore()

  // Get connection state from runtime store
  const { connectionState } = useRuntimeStore()

  // Rooms available on the connected event fetcher (null = not supported, e.g.
  // an old fetcher without /info or a local Event Bridge server).
  const [availableRooms, setAvailableRooms] = useState<FetcherRoom[] | null>(null)

  // Discover available rooms whenever the modal opens or the server settings
  // change. Failures fall back silently to manual room entry.
  useEffect(() => {
    if (!isOpen) return

    const controller = new AbortController()
    // Mirror the connection settings as a `host:port` url; the SDK derives the
    // matching http(s) /info endpoint (and infers https for port 443).
    fetchInfo({
      url: `${serverHost}:${serverPort}`,
      token: serverBridgeAuthToken,
      signal: controller.signal,
    }).then(info => {
      if (!controller.signal.aborted) {
        setAvailableRooms(info?.rooms ?? null)
      }
    })

    return () => controller.abort()
  }, [isOpen, serverHost, serverPort, serverBridgeAuthToken])

  // Parse the comma-separated allowed rooms into a list of trimmed ids.
  const allowedRoomIds = allowedOrigins
    .split(',')
    .map(o => o.trim())
    .filter(Boolean)

  const toggleRoom = (roomId: number) => {
    const id = String(roomId)
    const next = allowedRoomIds.includes(id) ? allowedRoomIds.filter(o => o !== id) : [...allowedRoomIds, id]
    setAllowedOrigins(next.join(', '))
  }

  const handleOpacityChange = (values: number[]) => {
    const newOpacity = values[0]
    setOpacity(newOpacity)
  }

  const handleEventFontSizeChange = (values: number[]) => {
    const newFontSize = values[0]
    setBaseFontSize(newFontSize)
  }

  const handleAlwaysOnTopChange = (checked: boolean) => {
    setAlwaysOnTop(checked)
    window.electronAPI.setAlwaysOnTop(checked)
  }

  const handleClickThroughChange = (checked: boolean) => {
    setClickThrough(checked)
    window.electronAPI.setClickThrough(checked)
  }

  const handleShowInteractionEventsChange = (checked: boolean) => {
    setShowInteractionEvents(checked)
  }

  const handleShowGiftFreeChange = (checked: boolean) => {
    setShowGiftFree(checked)
  }

  const handleShowEntryEffectChange = (checked: boolean) => {
    setShowEntryEffect(checked)
  }

  const handleServerHostChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value
    setServerHost(value)
  }

  const handleServerPortChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value
    setServerPort(value)
  }

  const handleServerBridgeAuthTokenChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value
    setServerBridgeAuthToken(value)
  }

  const handleAllowedOriginsChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value
    setAllowedOrigins(value)
  }

  const handleCustomCSSChange = (e: React.ChangeEvent<HTMLTextAreaElement>) => {
    const value = e.target.value
    setCustomCSS(value)
  }

  return (
    <Dialog open={isOpen} onOpenChange={open => !open && onClose()}>
      <DialogContent className='bg-bg/90'>
        <DialogHeader>
          <DialogTitle>设置</DialogTitle>
        </DialogHeader>
        <ScrollArea className='-mx-4 -mb-4 h-[calc(100vh-200px)]'>
          <div className='space-y-4 p-4'>
            <div className='space-y-1'>
              <div className='flex'>
                <Checkbox id='always-on-top' checked={alwaysOnTop} onCheckedChange={handleAlwaysOnTopChange} />
                <Label className='pl-1' htmlFor='always-on-top'>
                  窗口置顶
                </Label>
              </div>
              <p className='text-fg/60 text-sm ml-5'>让悬浮窗显示在其他窗口上方。</p>
            </div>

            <div className='space-y-1'>
              <div className='flex'>
                <Checkbox id='click-through' checked={clickThrough} onCheckedChange={handleClickThroughChange} />
                <Label className='pl-1' htmlFor='click-through'>
                  鼠标穿透
                </Label>
              </div>
              <p className='text-fg/60 text-sm ml-5'>
                点击可穿过悬浮窗，标题栏仍可操作。可从标题栏菜单选择「输入弹幕」。
              </p>
            </div>

            <div className='space-y-1'>
              <div className='flex'>
                <Checkbox id='show-gift-free' checked={showGiftFree} onCheckedChange={handleShowGiftFreeChange} />
                <Label className='pl-1' htmlFor='show-gift-free'>
                  显示免费礼物
                </Label>
              </div>
              <p className='text-fg/60 text-sm ml-5'>在弹幕列表中显示银瓜子礼物。</p>
            </div>

            <div className='space-y-1'>
              <div className='flex'>
                <Checkbox
                  id='show-entry-effect'
                  checked={showEntryEffect}
                  onCheckedChange={handleShowEntryEffectChange}
                />
                <Label className='pl-1' htmlFor='show-entry-effect'>
                  显示入场特效
                </Label>
              </div>
              <p className='text-fg/60 text-sm ml-5'>显示贵宾进入直播间时的入场特效。</p>
            </div>

            <div className='space-y-1'>
              <div className='flex'>
                <Checkbox
                  id='show-interaction-events'
                  checked={showInteractionEvents}
                  onCheckedChange={handleShowInteractionEventsChange}
                />
                <Label className='pl-1' htmlFor='show-interaction-events'>
                  显示互动事件
                </Label>
              </div>
              <p className='text-fg/60 text-sm ml-5'>
                显示观众进入直播间、关注、分享和点赞等互动。
              </p>
            </div>

            <div className='space-y-1'>
              <Label>背景不透明度</Label>
              <div>
                <Slider
                  min={10}
                  max={100}
                  marks={[
                    { value: 10, label: '10%' },
                    { value: 20, label: '20%' },
                    { value: 50, label: '50%' },
                    { value: 90, label: '90%' },
                    { value: 100, label: '100%' },
                  ]}
                  value={[opacity]}
                  onValueChange={handleOpacityChange}
                />
              </div>
            </div>

            <div className='space-y-1'>
              <Label>弹幕字号</Label>
              <div>
                <Slider
                  min={12}
                  max={64}
                  marks={[
                    { value: 20, label: '默认' },
                    { value: 12, label: '小' },
                    { value: 32, label: '大' },
                  ]}
                  value={[baseFontSize]}
                  onValueChange={handleEventFontSizeChange}
                />
              </div>
            </div>

            <div className='space-y-1'>
              <Label className='pb-1' htmlFor='custom-css'>
                自定义 CSS
              </Label>
              <Textarea
                id='custom-css'
                placeholder='/* 在这里添加自定义 CSS */&#10;.event.message {&#10;  background-color: rgba(0, 255, 0, 0.1);&#10;  border-left: 3px solid #00ff00;&#10;}&#10;&#10;.username {&#10;  color: #ff6b6b !important;&#10;  font-weight: bold;&#10;}'
                value={customCSS}
                onChange={handleCustomCSSChange}
                className='font-mono text-sm min-h-30'
              />
              <p className='text-fg/60 text-xs'>
                使用 CSS 自定义悬浮窗样式，兼容 LAPLACE Chat 模板。
              </p>
            </div>

            <h3 className='font-bold'>服务器设置</h3>
            <div className='space-y-1'>
              <Label className='pb-1' htmlFor='server-host'>
                服务器地址
              </Label>
              <Input
                type='text'
                id='server-host'
                value={serverHost}
                onChange={handleServerHostChange}
                placeholder='localhost'
              />
              <p className='text-fg/60 text-sm'>LAPLACE Event Bridge 的主机地址。</p>
            </div>

            <div className='space-y-1'>
              <Label className='pb-1' htmlFor='server-port'>
                服务器端口
              </Label>
              <InputNumber
                min={1}
                max={65535}
                id='server-port'
                value={serverPort}
                onChange={handleServerPortChange}
                placeholder='9696'
              />
              <p className='text-fg/60 text-sm'>LAPLACE Event Bridge 的端口号。</p>
            </div>

            <div className='space-y-1'>
              <Label className='pb-1' htmlFor='server-bridge-auth-token'>
                服务器认证令牌
              </Label>
              <Input
                type='password'
                id='server-bridge-auth-token'
                value={serverBridgeAuthToken}
                onChange={handleServerBridgeAuthTokenChange}
                placeholder='选填'
              />
              <p className='text-fg/60 text-sm'>服务器要求身份验证时填写。</p>
            </div>

            <div className='space-y-1'>
              <Label className='pb-1' htmlFor='allowed-origins'>
                允许的直播间
              </Label>
              <Input
                type='text'
                id='allowed-origins'
                value={allowedOrigins}
                onChange={handleAllowedOriginsChange}
                placeholder='例如 1234, 5678'
              />
              <p className='text-fg/60 text-sm'>
                用英文逗号分隔房间号。留空时接收所有直播间的事件。
              </p>

              {availableRooms && availableRooms.length > 0 && (
                <div className='space-y-1 pt-1'>
                  <p className='text-fg/60 text-sm'>可点击下方直播间，添加到列表或从列表移除。</p>
                  <div className='flex flex-wrap gap-1'>
                    {availableRooms.map(room => {
                      const selected = allowedRoomIds.includes(String(room.roomId))
                      return (
                        <Button
                          key={room.roomId}
                          type='button'
                          size='sm'
                          variant={selected ? 'solid' : 'outline'}
                          tint={selected ? 'accent' : 'default'}
                          onClick={() => toggleRoom(room.roomId)}
                        >
                          {room.username || '直播间'}
                          <span className='opacity-60'>{room.roomId}</span>
                        </Button>
                      )
                    })}
                  </div>
                </div>
              )}
            </div>

            <div>
              <p>
                连接状态 <strong>{connectionStateLabels[connectionState]}</strong>
                <br />
                {connectionState === ConnectionState.CONNECTED && (
                  <span>
                    服务器地址 {serverHost}:{serverPort}
                  </span>
                )}
              </p>
            </div>
          </div>
        </ScrollArea>
      </DialogContent>
    </Dialog>
  )
}
