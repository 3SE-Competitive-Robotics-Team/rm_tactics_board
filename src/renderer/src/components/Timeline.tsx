import React, { useCallback, useRef, useState } from 'react'
import * as Slider from '@radix-ui/react-slider'
import { useStore } from '../store/useStore'
import { formatTime } from '../lib/utils'
import { Clock, Plus, Trash2, Zap, X, Check, PenLine, Eye } from 'lucide-react'
import { MATCH_DURATION_MS } from '@shared/types'

interface TimelineProps {
  selectedTransitionId: string | null
  showAllTransitions: boolean
  onSelectTransition: (id: string) => void
  onToggleShowAllTransitions: () => void
  onOpenCurveEditor: () => void
}

/**
 * 时间轴组件。
 *
 * 支持右键拖拽选中时间段 → 进入批量录制模式。
 * 录制模式中可多次拖拽不同机器人，退出时固化为一个过渡段。
 */
export function Timeline({
  selectedTransitionId,
  showAllTransitions,
  onSelectTransition,
  onToggleShowAllTransitions,
  onOpenCurveEditor,
}: TimelineProps) {
  const currentTime = useStore((s) => s.currentTime)
  const keyframes = useStore((s) => s.keyframes)
  const transitions = useStore((s) => s.transitions)
  const recordingMode = useStore((s) => s.recordingMode)
  const setTime = useStore((s) => s.setTime)
  const goToKeyframe = useStore((s) => s.goToKeyframe)
  const addKeyframeAtCurrentTime = useStore((s) => s.addKeyframeAtCurrentTime)
  const deleteKeyframe = useStore((s) => s.deleteKeyframe)
  const enterRecordingRange = useStore((s) => s.enterRecordingRange)
  const exitRecordingMode = useStore((s) => s.exitRecordingMode)
  const cancelRecordingMode = useStore((s) => s.cancelRecordingMode)

  // 右键拖选范围（松开后立即进入录制模式，不持久保留 selectionRange）
  const trackRef = useRef<HTMLDivElement>(null)
  const [selectionRange, setSelectionRange] = useState<{ start: number; end: number } | null>(null)
  const isRightDragging = useRef(false)
  const rightDragStartX = useRef(0)

  const currentIdx = useStore((s) => {
    let idx = 0
    for (let i = 0; i < s.keyframes.length; i++) {
      if (s.keyframes[i].timeOffset <= s.currentTime) idx = i
    }
    return idx
  })

  // 时间轴像素 → 毫秒
  const pixelToTime = useCallback((clientX: number) => {
    const track = trackRef.current
    if (!track) return 0
    const rect = track.getBoundingClientRect()
    const ratio = (clientX - rect.left) / rect.width
    return Math.max(0, Math.min(MATCH_DURATION_MS, ratio * MATCH_DURATION_MS))
  }, [])

  // 右键按下：开始范围选择
  const handleTrackMouseDown = useCallback(
    (e: React.MouseEvent) => {
      if (e.button !== 2) return // 只响应右键
      e.preventDefault()
      isRightDragging.current = true
      rightDragStartX.current = e.clientX
      const startTime = pixelToTime(e.clientX)
      setSelectionRange({ start: startTime, end: startTime })
    },
    [pixelToTime]
  )

  // 鼠标移动：更新范围
  const handleTrackMouseMove = useCallback(
    (e: React.MouseEvent) => {
      if (!isRightDragging.current) return
      const endTime = pixelToTime(e.clientX)
      setSelectionRange((prev) =>
        prev ? { start: prev.start, end: endTime } : null
      )
    },
    [pixelToTime]
  )

  // 松开右键：进入录制模式
  const handleTrackMouseUp = useCallback(
    (e: React.MouseEvent) => {
      if (!isRightDragging.current) return
      isRightDragging.current = false
      if (e.button !== 2) return

      if (selectionRange) {
        const start = Math.min(selectionRange.start, selectionRange.end)
        const end = Math.max(selectionRange.start, selectionRange.end)
        const minDuration = 500 // 500ms 以上才有效
        if (end - start >= minDuration) {
          enterRecordingRange(start, end)
        }
      }
      setSelectionRange(null)
    },
    [selectionRange, enterRecordingRange]
  )

  // 阻止浏览器默认右键菜单
  const handleContextMenu = useCallback((e: React.MouseEvent) => {
    e.preventDefault()
  }, [])

  return (
    <div className="flex flex-col border-t border-zinc-800 bg-zinc-900/80 backdrop-blur">
      {/* 录制模式横幅 */}
      {recordingMode && (
        <div className="flex items-center justify-between px-4 py-2 bg-rm-gold/10 border-b border-rm-gold/20">
          <div className="flex items-center gap-2">
            <PenLine className="w-4 h-4 text-rm-gold" />
            <span className="text-sm font-medium text-rm-gold">批量录制模式</span>
            <span className="text-xs text-zinc-400 font-mono">
              {formatTime(recordingMode.rangeStart)} → {formatTime(recordingMode.rangeEnd)}
              <span className="ml-2 text-zinc-500">
                ({((recordingMode.rangeEnd - recordingMode.rangeStart) / 1000).toFixed(1)}s)
              </span>
            </span>
          </div>
          <div className="flex items-center gap-2">
            {recordingMode.recordedEntityIds.length > 0 && (
              <span className="text-xs text-zinc-400">
                已记录 <span className="text-rm-gold">{recordingMode.recordedEntityIds.length}</span> 个机器人
              </span>
            )}
            <div className="w-px h-4 bg-zinc-700" />
            <button
              onClick={exitRecordingMode}
              className="flex items-center gap-1 px-2.5 py-1 text-xs rounded bg-rm-gold/20 hover:bg-rm-gold/30 text-rm-gold transition-colors"
            >
              <Check className="w-3 h-3" />
              完成
            </button>
            <button
              onClick={cancelRecordingMode}
              className="flex items-center gap-1 px-2.5 py-1 text-xs rounded bg-zinc-800 hover:bg-zinc-700 text-zinc-400 hover:text-zinc-200 transition-colors"
            >
              <X className="w-3 h-3" />
              取消
            </button>
          </div>
        </div>
      )}

      <div className="px-4 pt-3 pb-2">
        {/* 标题栏 */}
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-2">
            <Clock className="w-3.5 h-3.5 text-zinc-500" />
            <span className="text-xs text-zinc-500 font-medium">
              时间线
              <span className="ml-2 font-mono text-zinc-400">{formatTime(currentTime)}</span>
            </span>
            {/* 操作提示 */}
            {!recordingMode && (
              <span className="text-[10px] text-zinc-600 ml-2 hidden sm:inline">
                右键拖选时间段 → 批量录制
              </span>
            )}
          </div>
          <div className="flex items-center gap-2">
            {transitions.length > 0 && (
              <>
                <button
                  onClick={onToggleShowAllTransitions}
                  className={`flex items-center gap-1 px-2 py-1 text-xs rounded transition-colors ${
                    showAllTransitions
                      ? 'bg-rm-gold/20 text-rm-gold'
                      : 'bg-zinc-800 hover:bg-zinc-700 text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  <Eye className="w-3 h-3" />
                  全部路径
                </button>
                <button
                  onClick={onOpenCurveEditor}
                  className="flex items-center gap-1 px-2 py-1 text-xs rounded bg-zinc-800 hover:bg-zinc-700 text-zinc-400 hover:text-zinc-200 transition-colors"
                >
                  <Zap className="w-3 h-3" />
                  曲线
                </button>
              </>
            )}
            <button
              onClick={addKeyframeAtCurrentTime}
              className="flex items-center gap-1 px-2 py-1 text-xs rounded bg-zinc-800 hover:bg-zinc-700 text-zinc-400 hover:text-zinc-200 transition-colors"
            >
              <Plus className="w-3 h-3" />
              关键帧
            </button>
          </div>
        </div>

        <Slider.Root
          className="relative flex items-center w-full h-14 select-none touch-none group"
          value={[currentTime]}
          min={0}
          max={MATCH_DURATION_MS}
          step={100}
          onValueChange={([v]) => setTime(v)}
        >
          <Slider.Track className="relative w-full h-full rounded-md bg-zinc-950" ref={trackRef}>
            <Slider.Range className="absolute h-full bg-rm-red/10" />

            {/* 录制模式范围高亮 */}
            {recordingMode && (
              <div
                className="absolute top-0 h-full bg-rm-gold/15 border-x border-rm-gold/40 z-5 pointer-events-none"
                style={{
                  left: `${(recordingMode.rangeStart / MATCH_DURATION_MS) * 100}%`,
                  width: `${((recordingMode.rangeEnd - recordingMode.rangeStart) / MATCH_DURATION_MS) * 100}%`,
                }}
              />
            )}

            {/* 右键拖选预览高亮 */}
            {selectionRange && (
              <div
                className="absolute top-0 h-full bg-rm-gold/10 border-x border-rm-gold/30 z-5 pointer-events-none"
                style={{
                  left: `${(Math.min(selectionRange.start, selectionRange.end) / MATCH_DURATION_MS) * 100}%`,
                  width: `${(Math.abs(selectionRange.end - selectionRange.start) / MATCH_DURATION_MS) * 100}%`,
                }}
              />
            )}

            {/* 分钟刻度（底部） */}
            {Array.from({ length: 8 }, (_, i) => {
              const pct = (i / 7) * 100
              return (
                <div
                  key={i}
                  className="absolute bottom-1.5 flex flex-col items-center pointer-events-none"
                  style={{ left: `${pct}%` }}
                >
                  <div className="w-px h-3 bg-zinc-700" />
                  <span className="text-[10px] text-zinc-600 mt-0.5 whitespace-nowrap">
                    {formatTime(i * 60 * 1000)}
                  </span>
                </div>
              )
            })}

            {/* 关键帧菱形标记（中间区域） */}
            {keyframes.map((kf, idx) => {
              const pct = (kf.timeOffset / MATCH_DURATION_MS) * 100
              const isCurrent = idx === currentIdx
              return (
                <div
                  key={kf.id}
                  className="absolute top-1/2 -translate-y-1/2 pointer-events-auto z-10"
                  style={{ left: `${pct}%`, marginLeft: '-6px' }}
                >
                  <button
                    type="button"
                    onClick={() => goToKeyframe(idx)}
                    className={`block transition-all ${
                      isCurrent
                        ? 'w-4 h-4 bg-rm-gold shadow-lg shadow-rm-gold/30'
                        : 'w-3 h-3 bg-zinc-500 hover:bg-zinc-400'
                    }`}
                    style={{ clipPath: 'polygon(50% 0%, 100% 50%, 50% 100%, 0% 50%)' }}
                    title={`关键帧 ${idx}: ${formatTime(kf.timeOffset)}`}
                  />
                  {isCurrent && (
                    <span className="absolute left-5 -top-0.5 text-[9px] text-rm-gold font-mono whitespace-nowrap pointer-events-none z-20">
                      {formatTime(kf.timeOffset)}
                    </span>
                  )}
                  {idx > 0 && (
                    <button
                      type="button"
                      onClick={() => deleteKeyframe(kf.id)}
                      className="absolute -top-2 -right-2 hidden group-hover/btn:block w-3.5 h-3.5 rounded-full bg-red-600/80 hover:bg-red-500 flex items-center justify-center"
                    >
                      <Trash2 className="w-2 h-2 text-white" />
                    </button>
                  )}
                </div>
              )
            })}

            {/* 录制模式右键拖选层 — 覆盖在 Slider Track 上 */}
            <div
              className="absolute inset-0 z-20"
              onMouseDown={handleTrackMouseDown}
              onMouseMove={handleTrackMouseMove}
              onMouseUp={handleTrackMouseUp}
              onMouseLeave={() => {
                if (isRightDragging.current) {
                  isRightDragging.current = false
                  setSelectionRange(null)
                }
              }}
              onContextMenu={handleContextMenu}
            />
          </Slider.Track>

          <Slider.Thumb className="block w-4 h-4 bg-rm-gold rounded-full shadow-lg shadow-rm-gold/30 focus:outline-none focus:ring-2 focus:ring-rm-gold/50 hover:scale-110 transition-transform cursor-grab active:cursor-grabbing z-30" />
        </Slider.Root>
      </div>

      {/* 过渡段 */}
      {transitions.length > 0 && (
        <div className="px-4 pb-2 flex gap-2 overflow-x-auto">
          {transitions.map((tr, idx) => {
            const f = keyframes.find((k) => k.id === tr.fromKeyframeId)
            const t = keyframes.find((k) => k.id === tr.toKeyframeId)
            const names = Object.keys(tr.motions)
              .map((id) => useStore.getState().entities.find((e) => e.id === id)?.label || id)
              .join(', ')
            return (
              <button
                key={tr.id}
                type="button"
                onClick={() => onSelectTransition(tr.id)}
                className={`flex-shrink-0 px-2 py-1 rounded text-[10px] transition-colors ${
                  selectedTransitionId === tr.id
                    ? 'bg-rm-gold/20 text-rm-gold border border-rm-gold/30'
                    : 'bg-zinc-800/50 hover:bg-zinc-800 text-zinc-400 border border-transparent'
                }`}
              >
                <span className="text-zinc-500">#{idx + 1}</span>{' '}
                {f && t && <span>{formatTime(f.timeOffset)} → {formatTime(t.timeOffset)}</span>}
                {names && <span className="text-zinc-500 ml-1">({names})</span>}
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}
