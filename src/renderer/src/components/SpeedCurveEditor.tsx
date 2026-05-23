import React, { useRef, useEffect, useState, useCallback } from 'react'
import { useStore } from '../store/useStore'
import { X } from 'lucide-react'
import type { Position } from '@shared/types'

interface SpeedCurveEditorProps {
  onClose: () => void
}

export function SpeedCurveEditor({ onClose }: SpeedCurveEditorProps) {
  const transitions = useStore((s) => s.transitions)
  const keyframes = useStore((s) => s.keyframes)
  const entities = useStore((s) => s.entities)
  const updateTransitionCurve = useStore((s) => s.updateTransitionCurve)
  const updateTransitionDuration = useStore((s) => s.updateTransitionDuration)

  const [selectedTransitionId, setSelectedTransitionId] = useState<string>(
    transitions.length > 0 ? transitions[0].id : ''
  )
  const [selectedEntityId, setSelectedEntityId] = useState<string>('')

  const selectedTransition = transitions.find((t) => t.id === selectedTransitionId)
  const entityIds = selectedTransition ? Object.keys(selectedTransition.motions) : []

  useEffect(() => {
    if (entityIds.length > 0 && !entityIds.includes(selectedEntityId)) {
      setSelectedEntityId(entityIds[0])
    }
  }, [entityIds, selectedEntityId])

  const selectedMotion = selectedTransition?.motions[selectedEntityId]
  const [cp1, cp2] = selectedMotion?.speedCurve ?? [{ x: 0.25, y: 0.1 }, { x: 0.75, y: 0.9 }]
  const duration = selectedMotion?.duration ?? 2000

  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [draggingPoint, setDraggingPoint] = useState<number | null>(null)
  const [previewProgress, setPreviewProgress] = useState(0)

  const CANVAS_SIZE = 240
  const PADDING = 20
  const G = CANVAS_SIZE - PADDING * 2

  // 渲染
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const dpr = window.devicePixelRatio || 1
    canvas.width = CANVAS_SIZE * dpr
    canvas.height = CANVAS_SIZE * dpr
    ctx.scale(dpr, dpr)
    ctx.clearRect(0, 0, CANVAS_SIZE, CANVAS_SIZE)

    ctx.fillStyle = '#18181b'
    ctx.fillRect(0, 0, CANVAS_SIZE, CANVAS_SIZE)

    // 网格
    ctx.strokeStyle = 'rgba(255,255,255,0.06)'
    ctx.lineWidth = 0.5
    for (let i = 0; i <= 4; i++) {
      const p = PADDING + (G / 4) * i
      ctx.beginPath(); ctx.moveTo(p, PADDING); ctx.lineTo(p, CANVAS_SIZE - PADDING); ctx.stroke()
      ctx.beginPath(); ctx.moveTo(PADDING, p); ctx.lineTo(CANVAS_SIZE - PADDING, p); ctx.stroke()
    }

    // 对角线
    ctx.strokeStyle = 'rgba(255,255,255,0.1)'
    ctx.lineWidth = 1
    ctx.setLineDash([4, 4])
    ctx.beginPath(); ctx.moveTo(PADDING, CANVAS_SIZE - PADDING); ctx.lineTo(CANVAS_SIZE - PADDING, PADDING); ctx.stroke()
    ctx.setLineDash([])

    // Canvas 坐标: Y向下
    // 曲线坐标: cp.x = 路径进度(左→右), cp.y = 时间进度(下→上)
    // Canvas: sx = PADDING + cp.x * G, sy = PADDING + (1-cp.y) * G
    const p1x = cp1.x, p1y = 1 - cp1.y
    const p2x = cp2.x, p2y = 1 - cp2.y

    // 曲线
    // 用 300 点采样使曲线足够平滑
    const SAMPLES = 300
    ctx.strokeStyle = '#f1c40f'
    ctx.lineWidth = 2.5
    ctx.beginPath()
    for (let i = 0; i <= SAMPLES; i++) {
      const t = i / SAMPLES
      const x = 3 * (1 - t) ** 2 * t * p1x + 3 * (1 - t) * t ** 2 * p2x + t ** 3
      const y = 3 * (1 - t) ** 2 * t * p1y + 3 * (1 - t) * t ** 2 * p2y + t ** 3
      const sx = PADDING + x * G
      const sy = PADDING + y * G
      i === 0 ? ctx.moveTo(sx, sy) : ctx.lineTo(sx, sy)
    }
    ctx.stroke()

    // 控制柄连线
    const s1 = { x: PADDING + p1x * G, y: PADDING + p1y * G }
    const s2 = { x: PADDING + p2x * G, y: PADDING + p2y * G }
    ctx.strokeStyle = 'rgba(255,255,255,0.3)'
    ctx.lineWidth = 1
    ctx.beginPath(); ctx.moveTo(PADDING, CANVAS_SIZE - PADDING); ctx.lineTo(s1.x, s1.y); ctx.stroke()
    ctx.beginPath(); ctx.moveTo(CANVAS_SIZE - PADDING, PADDING); ctx.lineTo(s2.x, s2.y); ctx.stroke()

    // 控制点
    for (const cp of [s1, s2]) {
      ctx.fillStyle = '#fff'
      ctx.beginPath(); ctx.arc(cp.x, cp.y, 6, 0, Math.PI * 2); ctx.fill()
      ctx.strokeStyle = '#f1c40f'
      ctx.lineWidth = 2
      ctx.beginPath(); ctx.arc(cp.x, cp.y, 6, 0, Math.PI * 2); ctx.stroke()
    }

    // 预览指示器（用同样的采样密度定位到最近的点）
    if (previewProgress > 0) {
      const t = previewProgress
      const x = 3 * (1 - t) ** 2 * t * p1x + 3 * (1 - t) * t ** 2 * p2x + t ** 3
      const y = 3 * (1 - t) ** 2 * t * p1y + 3 * (1 - t) * t ** 2 * p2y + t ** 3
      const sx = PADDING + x * G
      const sy = PADDING + y * G
      ctx.fillStyle = 'rgba(241, 196, 15, 0.3)'
      ctx.beginPath(); ctx.arc(sx, sy, 10, 0, Math.PI * 2); ctx.fill()
      ctx.fillStyle = '#f1c40f'
      ctx.beginPath(); ctx.arc(sx, sy, 4, 0, Math.PI * 2); ctx.fill()
    }

    // 轴标签
    ctx.fillStyle = 'rgba(255,255,255,0.3)'
    ctx.font = '9px monospace'
    ctx.textAlign = 'center'
    ctx.fillText('路径进度 →', CANVAS_SIZE / 2, CANVAS_SIZE - 2)
    ctx.textAlign = 'right'
    ctx.textBaseline = 'middle'
    ctx.fillText('← 时间进度', 14, CANVAS_SIZE / 2)
  }, [cp1, cp2, previewProgress])

  // 鼠标
  const handleCanvasMouseDown = useCallback(
    (e: React.MouseEvent<HTMLCanvasElement>) => {
      const rect = canvasRef.current?.getBoundingClientRect()
      if (!rect) return
      const mx = e.clientX - rect.left
      const my = e.clientY - rect.top

      const d1 = Math.hypot(
        mx - (PADDING + cp1.x * G),
        my - (PADDING + (1 - cp1.y) * G)
      )
      const d2 = Math.hypot(
        mx - (PADDING + cp2.x * G),
        my - (PADDING + (1 - cp2.y) * G)
      )

      if (d1 < 15) setDraggingPoint(0)
      else if (d2 < 15) setDraggingPoint(1)
    },
    [cp1, cp2]
  )

  const handleCanvasMouseMove = useCallback(
    (e: React.MouseEvent<HTMLCanvasElement>) => {
      if (draggingPoint === null || !selectedTransitionId || !selectedEntityId) return
      const rect = canvasRef.current?.getBoundingClientRect()
      if (!rect) return

      const mx = Math.max(0, Math.min(1, (e.clientX - rect.left - PADDING) / G))
      const my = Math.max(0, Math.min(1, 1 - (e.clientY - rect.top - PADDING) / G))

      const newCp1 = draggingPoint === 0 ? { x: mx, y: my } : cp1
      const newCp2 = draggingPoint === 1 ? { x: mx, y: my } : cp2

      updateTransitionCurve(selectedTransitionId, selectedEntityId, [newCp1, newCp2])
    },
    [draggingPoint, selectedTransitionId, selectedEntityId, cp1, cp2, updateTransitionCurve]
  )

  const handleCanvasMouseUp = useCallback(() => setDraggingPoint(null), [])

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm">
      <div className="bg-zinc-900 border border-zinc-700 rounded-xl shadow-2xl w-[600px] max-h-[80vh] overflow-y-auto">
        <div className="flex items-center justify-between px-4 py-3 border-b border-zinc-700">
          <h2 className="text-sm font-semibold text-zinc-200 flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-rm-gold" />
            速度曲线编辑器
          </h2>
          <button onClick={onClose} className="p-1 rounded-md hover:bg-zinc-700 text-zinc-400 transition-colors">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-4">
          {/* 选择过渡 */}
          <div className="space-y-1.5">
            <label className="text-xs text-zinc-500">选择过渡段</label>
            <select
              value={selectedTransitionId}
              onChange={(e) => setSelectedTransitionId(e.target.value)}
              className="w-full px-3 py-1.5 text-xs rounded-md bg-zinc-800 border border-zinc-700 text-zinc-200"
            >
              {transitions.map((tr, idx) => {
                const f = keyframes.find((k) => k.id === tr.fromKeyframeId)
                const t = keyframes.find((k) => k.id === tr.toKeyframeId)
                return (
                  <option key={tr.id} value={tr.id}>
                    过渡 {idx + 1}: {f ? `${Math.round(f.timeOffset / 1000)}s` : '?'} → {t ? `${Math.round(t.timeOffset / 1000)}s` : '?'}
                  </option>
                )
              })}
            </select>
          </div>

          {/* 选择实体 */}
          {entityIds.length > 0 && (
            <div className="space-y-1.5">
              <label className="text-xs text-zinc-500">选择实体</label>
              <select
                value={selectedEntityId}
                onChange={(e) => setSelectedEntityId(e.target.value)}
                className="w-full px-3 py-1.5 text-xs rounded-md bg-zinc-800 border border-zinc-700 text-zinc-200"
              >
                {entityIds.map((id) => {
                  const e = entities.find((en) => en.id === id)
                  return <option key={id} value={id}>{e?.label || id}</option>
                })}
              </select>
            </div>
          )}

          {/* 持续时间 */}
          <div className="space-y-1.5">
            <label className="text-xs text-zinc-500">持续时间（毫秒）</label>
            <input
              type="range" min={500} max={30000} step={100}
              value={duration}
              onChange={(e) => { if (selectedTransitionId) updateTransitionDuration(selectedTransitionId, parseInt(e.target.value)) }}
              className="w-full accent-rm-gold"
            />
            <div className="flex justify-between text-[10px] text-zinc-500">
              <span>0.5s</span>
              <span className="text-zinc-300 font-mono">{(duration / 1000).toFixed(1)}s</span>
              <span>30s</span>
            </div>
          </div>

          {/* 曲线 */}
          <div className="flex items-start gap-6">
            <div className="space-y-1.5">
              <div className="text-[10px] text-zinc-500 text-center">拖拽控制点调整速度曲线</div>
              <canvas
                ref={canvasRef}
                style={{ width: CANVAS_SIZE, height: CANVAS_SIZE }}
                className="border border-zinc-700 rounded-lg cursor-crosshair"
                onMouseDown={handleCanvasMouseDown}
                onMouseMove={handleCanvasMouseMove}
                onMouseUp={handleCanvasMouseUp}
                onMouseLeave={handleCanvasMouseUp}
              />
            </div>

            <div className="flex-1 space-y-2">
              <div className="text-xs text-zinc-400 font-medium">曲线说明</div>
              <div className="space-y-1.5 text-[11px] text-zinc-500 leading-relaxed">
                <p><span className="inline-block w-3 h-0.5 bg-rm-gold mr-1.5 align-middle" /><strong className="text-zinc-400">速度曲线</strong> 控制机器人沿路径移动时的速度变化</p>
                <p><span className="w-2 h-2 rounded-full bg-zinc-500 inline-block mr-1" />对角线 = 匀速</p>
                <p><span className="w-2 h-2 rounded-full bg-white inline-block mr-1" />拖拽 <strong className="text-zinc-400">白色控制点</strong> 调整曲线</p>
                <div className="mt-2 p-2 rounded bg-zinc-800/50 space-y-0.5">
                  <p className="text-zinc-400">曲线向上凸 → 先快后慢</p>
                  <p className="text-zinc-400">曲线向下凸 → 先慢后快</p>
                  <p className="text-zinc-400">S 形 → 慢-快-慢（缓入缓出）</p>
                </div>
              </div>
              <div className="pt-2">
                <label className="text-[10px] text-zinc-500 block mb-1">预览进度: {Math.round(previewProgress * 100)}%</label>
                <input
                  type="range" min={0} max={100}
                  value={Math.round(previewProgress * 100)}
                  onChange={(e) => setPreviewProgress(parseInt(e.target.value) / 100)}
                  className="w-full accent-rm-gold"
                />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
