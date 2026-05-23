import React, { useRef, useEffect, useCallback, useMemo } from 'react'
import { useStore } from '../store/useStore'
import type { Position, EntityDefinition, RobotDefinition, BuildingDefinition } from '@shared/types'
import { constrainToCatapultLine, formatTime, getMotionPath, getTransitionTimeRange } from '../lib/utils'
import { EntityContextMenu } from './EntityContextMenu'
import { RMUC_2026_FIELD_SIZE } from '../assets/robomaster-2026'

const TEAM_COLORS = {
  red: '#e74c3c',
  'red-light': '#ff6b6b',
  blue: '#3498db',
  'blue-light': '#5dade2',
}

const ROLE_SIZES: Record<string, number> = {
  hero: 28, infantry: 22, engineer: 24, sentry: 24, aircraft: 20,
  base: 36, outpost: 30,
}

const ROLE_LABELS: Record<string, string> = {
  hero: 'H', infantry: 'I', engineer: 'E', sentry: 'S', aircraft: 'A',
  base: 'B', outpost: 'O',
}

interface MapLayout {
  x: number
  y: number
  w: number
  h: number
  scale: number
}

interface MapViewProps {
  selectedTransitionId: string | null
  showAllTransitions: boolean
}

export function MapView({ selectedTransitionId, showAllTransitions }: MapViewProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const containerRef = useRef<HTMLDivElement>(null)
  const [canvasSize, setCanvasSize] = React.useState({ w: 1200, h: 600 })
  const [contextMenu, setContextMenu] = React.useState<{
    entity: EntityDefinition
    x: number
    y: number
  } | null>(null)
  const dragEntityId = useRef<string | null>(null)
  const isDragging = useRef(false)
  const animFrameRef = useRef<number>(0)

  const entities = useStore((s) => s.entities)
  const selectedEntityId = useStore((s) => s.selectedEntityId)
  const currentTime = useStore((s) => s.currentTime)
  const playing = useStore((s) => s.playing)
  const selectEntity = useStore((s) => s.selectEntity)
  const startDrag = useStore((s) => s.startDrag)
  const updateDrag = useStore((s) => s.updateDrag)
  const endDrag = useStore((s) => s.endDrag)
  const tick = useStore((s) => s.tick)
  const activeDrags = useStore((s) => s.activeDrags)
  const recordingMode = useStore((s) => s.recordingMode)
  const recordEntityMotionInMode = useStore((s) => s.recordEntityMotionInMode)
  const catapultLines = useStore((s) => s.catapultLines)
  const mapImagePath = useStore((s) => s.mapImagePath)
  const transitions = useStore((s) => s.transitions)
  const keyframes = useStore((s) => s.keyframes)
  const getSnapshotAt = useStore((s) => s.getSnapshotAt)

  // 调整 Canvas
  useEffect(() => {
    function resize() {
      const rect = containerRef.current?.getBoundingClientRect()
      if (rect) setCanvasSize({ w: rect.width, h: rect.height })
    }
    resize()
    window.addEventListener('resize', resize)
    return () => window.removeEventListener('resize', resize)
  }, [])

  // 播放循环
  useEffect(() => {
    if (!playing) return
    let last = performance.now()
    function loop(time: number) {
      const delta = time - last
      last = time
      tick(delta)
      animFrameRef.current = requestAnimationFrame(loop)
    }
    animFrameRef.current = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(animFrameRef.current)
  }, [playing, tick])

  // ----- 计算当前快照（全场面貌）-----
  const snapshot = useMemo(
    () => getSnapshotAt(currentTime),
    [currentTime, keyframes, transitions, getSnapshotAt]
  )

  // 合并拖拽中的位置覆盖
  const displayPositions = useMemo(() => {
    const pos: Record<string, Position> = {}
    for (const e of entities) {
      const s = snapshot[e.id]
      pos[e.id] = s ? { x: s.x, y: s.y } : { x: 400, y: 300 }
    }
    // 拖拽覆盖
    for (const d of activeDrags) {
      const last = d.path[d.path.length - 1]
      if (last) pos[d.entityId] = last
    }
    // 录制模式已记录的实体显示终点位置
    if (recordingMode) {
      for (const [eid, p] of Object.entries(recordingMode.pendingPositions)) {
        // 仅在非正在拖拽时覆盖（activeDrags 优先）
        if (!activeDrags.some((d) => d.entityId === eid)) {
          pos[eid] = p
        }
      }
    }
    return pos
  }, [entities, snapshot, activeDrags, recordingMode])

  const currentTransitionId = useMemo(() => {
    const sorted = [...keyframes].sort((a, b) => a.timeOffset - b.timeOffset)
    for (let i = 0; i < sorted.length - 1; i++) {
      const from = sorted[i]
      const to = sorted[i + 1]
      if (currentTime >= from.timeOffset && currentTime < to.timeOffset) {
        const adjacent = transitions.find((tr) => tr.fromKeyframeId === from.id && tr.toKeyframeId === to.id)
        if (adjacent) return adjacent.id
      }
    }
    const spanning = transitions
      .map((tr) => ({ transition: tr, range: getTransitionTimeRange(tr, sorted) }))
      .filter((item): item is { transition: typeof transitions[number]; range: { start: number; end: number } } =>
        item.range !== null && currentTime >= item.range.start && currentTime <= item.range.end
      )
      .sort((a, b) => (a.range.end - a.range.start) - (b.range.end - b.range.start))[0]
    if (spanning) return spanning.transition.id
    return null
  }, [currentTime, keyframes, transitions])

  const visibleTransitions = useMemo(() => {
    if (showAllTransitions) return transitions
    const focusId = selectedTransitionId ?? currentTransitionId
    return focusId ? transitions.filter((tr) => tr.id === focusId) : []
  }, [currentTransitionId, selectedTransitionId, showAllTransitions, transitions])

  const selectedRobotId = useMemo(() => {
    const selected = entities.find((e) => e.id === selectedEntityId)
    return selected?.type === 'robot' ? selected.id : null
  }, [entities, selectedEntityId])

  const mapLayout = useMemo<MapLayout>(() => {
    const scale = Math.min(canvasSize.w / RMUC_2026_FIELD_SIZE.w, canvasSize.h / RMUC_2026_FIELD_SIZE.h)
    const w = RMUC_2026_FIELD_SIZE.w * scale
    const h = RMUC_2026_FIELD_SIZE.h * scale
    return {
      x: (canvasSize.w - w) / 2,
      y: (canvasSize.h - h) / 2,
      w,
      h,
      scale,
    }
  }, [canvasSize])

  const toCanvasPos = useCallback(
    (pos: Position): Position => ({
      x: mapLayout.x + pos.x * mapLayout.scale,
      y: mapLayout.y + pos.y * mapLayout.scale,
    }),
    [mapLayout]
  )

  const fromCanvasPos = useCallback(
    (pos: Position): Position => ({
      x: Math.max(0, Math.min(RMUC_2026_FIELD_SIZE.w, (pos.x - mapLayout.x) / mapLayout.scale)),
      y: Math.max(0, Math.min(RMUC_2026_FIELD_SIZE.h, (pos.y - mapLayout.y) / mapLayout.scale)),
    }),
    [mapLayout]
  )

  // ---- 渲染 ----
  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    const dpr = window.devicePixelRatio || 1
    canvas.width = canvasSize.w * dpr
    canvas.height = canvasSize.h * dpr
    ctx.scale(dpr, dpr)
    ctx.clearRect(0, 0, canvasSize.w, canvasSize.h)

    // 背景
    ctx.fillStyle = '#1a2a1a'
    ctx.fillRect(0, 0, canvasSize.w, canvasSize.h)

    // 地图图片
    if (mapImagePath) {
      const img = new Image()
      img.src = mapImagePath
      if (img.complete && img.naturalWidth > 0) {
        ctx.drawImage(img, mapLayout.x, mapLayout.y, mapLayout.w, mapLayout.h)
        ctx.fillStyle = 'rgba(26, 42, 26, 0.3)'
        ctx.fillRect(0, 0, canvasSize.w, canvasSize.h)
      }
    }

    // 网格
    ctx.strokeStyle = 'rgba(255,255,255,0.05)'
    ctx.lineWidth = 1
    for (let x = 0; x <= canvasSize.w; x += 50) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, canvasSize.h); ctx.stroke()
    }
    for (let y = 0; y <= canvasSize.h; y += 50) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(canvasSize.w, y); ctx.stroke()
    }

    // 中线
    ctx.strokeStyle = 'rgba(255,255,255,0.15)'
    ctx.lineWidth = 2
    ctx.setLineDash([10, 10])
    ctx.beginPath(); ctx.moveTo(canvasSize.w / 2, 0); ctx.lineTo(canvasSize.w / 2, canvasSize.h); ctx.stroke()
    ctx.setLineDash([])

    // 飞猫线
    for (const line of catapultLines) {
      const start = toCanvasPos(line.points[0])
      const end = toCanvasPos(line.points[1])
      ctx.strokeStyle = line.team === 'red' ? 'rgba(231,76,60,0.4)' : 'rgba(52,152,219,0.4)'
      ctx.lineWidth = 2
      ctx.setLineDash([6, 4])
      ctx.beginPath()
      ctx.moveTo(start.x, start.y)
      ctx.lineTo(end.x, end.y)
      ctx.stroke()
      ctx.setLineDash([])
      ctx.fillStyle = line.team === 'red' ? 'rgba(231,76,60,0.6)' : 'rgba(52,152,219,0.6)'
      ctx.font = '10px monospace'
      ctx.fillText(line.label, (start.x + end.x) / 2 + 4, (start.y + end.y) / 2 - 4)
    }

    // 录制模式已记录路径
    if (recordingMode) {
      for (const [, motion] of Object.entries(recordingMode.pendingMotions)) {
        if (motion.recordedPoints.length < 2) continue
        const start = toCanvasPos(motion.recordedPoints[0])
        const end = toCanvasPos(motion.recordedPoints[motion.recordedPoints.length - 1])
        ctx.strokeStyle = 'rgba(46, 204, 113, 0.5)'
        ctx.lineWidth = 2.5
        ctx.setLineDash([6, 4])
        ctx.beginPath()
        ctx.moveTo(start.x, start.y)
        for (let i = 1; i < motion.recordedPoints.length; i++) {
          const point = toCanvasPos(motion.recordedPoints[i])
          ctx.lineTo(point.x, point.y)
        }
        ctx.stroke()
        ctx.setLineDash([])
        // 起点和终点标记
        ctx.fillStyle = 'rgba(46, 204, 113, 0.6)'
        ctx.beginPath(); ctx.arc(start.x, start.y, 4, 0, Math.PI * 2); ctx.fill()
        ctx.fillStyle = 'rgba(46, 204, 113, 0.9)'
        ctx.beginPath(); ctx.arc(end.x, end.y, 4, 0, Math.PI * 2); ctx.fill()
      }
    }

    // 过渡路径
    const focusedTransitionId = selectedTransitionId ?? currentTransitionId
    for (const tr of visibleTransitions) {
      const isFocused = tr.id === focusedTransitionId
      for (const [entityId, motion] of Object.entries(tr.motions)) {
        if (selectedRobotId && entityId !== selectedRobotId) continue
        const path = getMotionPath(motion)
        if (path.length < 2) continue
        const start = toCanvasPos(path[0])
        const end = toCanvasPos(path[path.length - 1])
        ctx.strokeStyle = isFocused ? 'rgba(241, 196, 15, 0.62)' : 'rgba(241, 196, 15, 0.12)'
        ctx.lineWidth = isFocused ? 2.5 : 1
        ctx.beginPath()
        ctx.moveTo(start.x, start.y)
        for (let i = 1; i < path.length; i++) {
          const point = toCanvasPos(path[i])
          ctx.lineTo(point.x, point.y)
        }
        ctx.stroke()

        if (isFocused) {
          ctx.fillStyle = 'rgba(241, 196, 15, 0.5)'
          ctx.beginPath(); ctx.arc(start.x, start.y, 4, 0, Math.PI * 2); ctx.fill()
          ctx.fillStyle = 'rgba(241, 196, 15, 0.85)'
          ctx.beginPath(); ctx.arc(end.x, end.y, 4, 0, Math.PI * 2); ctx.fill()
        }
      }
    }

    // 当前拖拽路径
    for (const drag of activeDrags) {
      if (drag.path.length < 2) continue
      const start = toCanvasPos(drag.path[0])
      ctx.strokeStyle = 'rgba(241, 196, 15, 0.6)'
      ctx.lineWidth = 2
      ctx.setLineDash([4, 4])
      ctx.beginPath()
      ctx.moveTo(start.x, start.y)
      for (let i = 1; i < drag.path.length; i++) {
        const point = toCanvasPos(drag.path[i])
        ctx.lineTo(point.x, point.y)
      }
      ctx.stroke()
      ctx.setLineDash([])
    }

    // 绘制实体
    for (const entity of entities) {
      const pos = displayPositions[entity.id]
      if (!pos) continue
      const { x: ex, y: ey } = toCanvasPos(pos)
      const esnap = snapshot[entity.id]
      const hp = esnap?.hp ?? entity.maxHp
      const level = esnap?.level ?? 1
      const status = esnap?.status ?? 'alive'

      const isSelected = entity.id === selectedEntityId
      const isBuilding = entity.type === 'building'
      const teamColor = entity.team === 'red' ? TEAM_COLORS.red : TEAM_COLORS.blue
      const teamLight = entity.team === 'red' ? TEAM_COLORS['red-light'] : TEAM_COLORS['blue-light']
      const roleKey = entity.type === 'robot' ? (entity as RobotDefinition).role : (entity as BuildingDefinition).role
      const size = ROLE_SIZES[roleKey] || 22
      const label = ROLE_LABELS[roleKey] || '?'

      ctx.save()

      if (isSelected) {
        ctx.shadowColor = teamLight
        ctx.shadowBlur = 12
      }

      // 建筑底座
      if (isBuilding) {
        ctx.strokeStyle = teamLight
        ctx.lineWidth = 2
        ctx.setLineDash([4, 4])
        ctx.strokeRect(ex - size - 6, ey - size - 6, (size + 12) * 2, (size + 12) * 2)
        ctx.setLineDash([])
      }

      const alpha = isBuilding && status === 'dead' ? 0.4 : 1
      ctx.globalAlpha = alpha

      // 圆角方块
      const r = 4
      ctx.beginPath()
      ctx.moveTo(ex - size + r, ey - size)
      ctx.lineTo(ex + size - r, ey - size)
      ctx.arcTo(ex + size, ey - size, ex + size, ey - size + r, r)
      ctx.lineTo(ex + size, ey + size - r)
      ctx.arcTo(ex + size, ey + size, ex + size - r, ey + size, r)
      ctx.lineTo(ex - size + r, ey + size)
      ctx.arcTo(ex - size, ey + size, ex - size, ey + size - r, r)
      ctx.lineTo(ex - size, ey - size + r)
      ctx.arcTo(ex - size, ey - size, ex - size + r, ey - size, r)
      ctx.closePath()
      ctx.fillStyle = teamColor
      ctx.fill()

      if (isSelected) {
        ctx.strokeStyle = '#fff'
        ctx.lineWidth = 2
        ctx.stroke()
      }

      ctx.globalAlpha = 1
      ctx.shadowBlur = 0

      // 字母
      ctx.fillStyle = '#fff'
      ctx.font = `bold ${size * 0.8}px monospace`
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText(label, ex, ey)

      // 名称
      ctx.font = '10px sans-serif'
      ctx.fillStyle = teamLight
      ctx.textAlign = 'left'
      ctx.textBaseline = 'bottom'
      ctx.fillText(entity.label, ex + size + 4, ey - size)

      // 血条
      if (!isBuilding || status === 'alive') {
        const barW = size * 2 + 8
        const barH = 4
        const barX = ex - barW / 2
        const barY = ey + size + 4
        const ratio = Math.max(0, Math.min(1, hp / entity.maxHp))
        ctx.fillStyle = 'rgba(0,0,0,0.5)'
        ctx.fillRect(barX, barY, barW, barH)
        ctx.fillStyle = ratio > 0.5 ? '#2ecc71' : ratio > 0.25 ? '#f39c12' : '#e74c3c'
        ctx.fillRect(barX, barY, barW * ratio, barH)
      }

      // 等级
      if (entity.type === 'robot') {
        ctx.fillStyle = '#f1c40f'
        ctx.font = 'bold 9px monospace'
        ctx.textAlign = 'left'
        ctx.textBaseline = 'top'
        ctx.fillText(`Lv.${level}`, ex + size + 4, ey - size + 12)
      }

      ctx.restore()
    }
  }, [entities, selectedEntityId, activeDrags, catapultLines, visibleTransitions, canvasSize, mapImagePath, displayPositions, snapshot, recordingMode, selectedTransitionId, currentTransitionId, selectedRobotId, mapLayout, toCanvasPos])

  // ---- 交互 ----
  const getCanvasPos = useCallback(
    (e: React.MouseEvent | React.PointerEvent): Position => {
      const rect = canvasRef.current?.getBoundingClientRect()
      return rect ? { x: e.clientX - rect.left, y: e.clientY - rect.top } : { x: 0, y: 0 }
    },
    []
  )

  const hitTest = useCallback(
    (pos: Position): EntityDefinition | null => {
      const hitRadius = 28
      for (let i = entities.length - 1; i >= 0; i--) {
        const e = entities[i]
        const p = displayPositions[e.id]
        if (!p) continue
        const canvasPos = toCanvasPos(p)
        const dx = pos.x - canvasPos.x
        const dy = pos.y - canvasPos.y
        if (Math.sqrt(dx * dx + dy * dy) < hitRadius) return e
      }
      return null
    },
    [entities, displayPositions, toCanvasPos]
  )

  const handleMouseDown = useCallback(
    (e: React.MouseEvent) => {
      if (e.button !== 0) return
      const pos = getCanvasPos(e)
      const hit = hitTest(pos)

      if (hit && hit.type === 'robot') {
        isDragging.current = true
        dragEntityId.current = hit.id
        selectEntity(hit.id)
        startDrag(hit.id)
      } else if (hit) {
        selectEntity(hit.id)
      } else {
        selectEntity(null)
      }
    },
    [getCanvasPos, hitTest, selectEntity, startDrag]
  )

  const handleMouseMove = useCallback(
    (e: React.MouseEvent) => {
      const pos = getCanvasPos(e)

      if (isDragging.current && dragEntityId.current) {
        const dragged = entities.find((en) => en.id === dragEntityId.current)
        const isAircraft = dragged?.type === 'robot' && (dragged as RobotDefinition).role === 'aircraft'
        const mapPos = fromCanvasPos(pos)
        const constrained = isAircraft && dragged
          ? constrainToCatapultLine(mapPos, true, dragged.team, catapultLines)
          : mapPos
        updateDrag(dragEntityId.current, constrained)
      }

      const hit = hitTest(pos)
      const canvas = canvasRef.current
      if (canvas) {
        canvas.style.cursor = hit ? 'grab' : isDragging.current ? 'grabbing' : 'default'
      }
    },
    [getCanvasPos, hitTest, updateDrag, entities, catapultLines, fromCanvasPos]
  )

  const handleMouseUp = useCallback(() => {
    if (isDragging.current && dragEntityId.current) {
      const state = useStore.getState()
      const drag = state.activeDrags.find((d) => d.entityId === dragEntityId.current)
      if (state.recordingMode && drag && drag.path.length >= 2) {
        // 录制模式：累积到 pendingMotions，不创建关键帧
        const duration = state.recordingMode.rangeEnd - state.recordingMode.rangeStart
        recordEntityMotionInMode(dragEntityId.current, drag.path, duration)
        // 从 activeDrags 移除
        useStore.setState({ activeDrags: state.activeDrags.filter((d) => d.entityId !== dragEntityId.current) })
      } else {
        endDrag(dragEntityId.current, 2000)
      }
    }
    isDragging.current = false
    dragEntityId.current = null
  }, [endDrag, recordEntityMotionInMode])

  // 拖拽地图图片
  const [isDragOver, setIsDragOver] = React.useState(false)
  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault()
    setIsDragOver(false)
    const file = e.dataTransfer.files[0]
    if (file?.type.startsWith('image/')) {
      useStore.getState().setMapImage(URL.createObjectURL(file))
    }
  }, [])

  const handleContextMenu = useCallback(
    (e: React.MouseEvent) => {
      e.preventDefault()
      const pos = getCanvasPos(e)
      const hit = hitTest(pos)
      if (hit) setContextMenu({ entity: hit, x: e.clientX, y: e.clientY })
      else setContextMenu(null)
    },
    [getCanvasPos, hitTest]
  )

  // 录制模式渲染依赖
  const recordedCount = recordingMode?.recordedEntityIds.length ?? 0

  return (
    <div
      ref={containerRef}
      className={`w-full h-full relative ${isDragOver ? 'ring-2 ring-rm-gold ring-inset' : ''}`}
      onDragOver={(e) => { e.preventDefault(); setIsDragOver(true) }}
      onDragLeave={() => setIsDragOver(false)}
      onDrop={handleDrop}
    >
      {!mapImagePath && (
        <div className="absolute inset-0 flex items-center justify-center pointer-events-none z-10">
          <div className="text-center">
            <p className="text-zinc-600 text-sm mb-1">尚未加载地图</p>
            <p className="text-zinc-700 text-[11px]">拖拽地图图片到此区域导入</p>
          </div>
        </div>
      )}
      {/* 录制模式提示浮层 */}
      {recordingMode && (
        <div className="absolute top-3 left-3 z-20 pointer-events-none">
          <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-rm-gold/15 border border-rm-gold/30 backdrop-blur-sm">
            <span className="w-2 h-2 rounded-full bg-rm-gold animate-pulse" />
            <span className="text-xs text-rm-gold font-medium">录制中</span>
            <div className="w-px h-3 bg-zinc-600" />
            <span className="text-xs text-zinc-400 font-mono">
              {formatTime(recordingMode.rangeStart)} → {formatTime(recordingMode.rangeEnd)}
            </span>
            {recordedCount > 0 && (
              <>
                <div className="w-px h-3 bg-zinc-600" />
                <span className="text-xs text-zinc-400">
                  已记录 <span className="text-rm-gold">{recordedCount}</span>
                </span>
              </>
            )}
          </div>
        </div>
      )}

      <canvas
        ref={canvasRef}
        style={{ width: canvasSize.w, height: canvasSize.h }}
        className="block"
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseUp}
        onContextMenu={handleContextMenu}
      />
      {contextMenu && (
        <EntityContextMenu
          entity={contextMenu.entity}
          x={contextMenu.x}
          y={contextMenu.y}
          onClose={() => setContextMenu(null)}
        />
      )}
    </div>
  )
}
