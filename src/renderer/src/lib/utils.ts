import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'
import type {
  Position,
  Keyframe,
  Transition,
  EntitySnapshot,
  EntityMotion,
  SpeedCurveControlPoints,
} from '@shared/types'

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

/** 格式化毫秒为 mm:ss */
export function formatTime(ms: number): string {
  const totalSeconds = Math.floor(ms / 1000)
  const minutes = Math.floor(totalSeconds / 60)
  const seconds = totalSeconds % 60
  return `${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`
}

// ============================================================
//  速度曲线引擎
// ============================================================

/**
 * 给定时间进度 [0,1]，通过贝塞尔速度曲线求路径进度 [0,1]。
 *
 * 曲线的 X = 时间进度，Y = 路径进度。
 * 已知时间进度求路径进度 = 找曲线上 y 值。
 *
 * 使用牛顿法解方程 bezier_y(t) = timeProgress。
 */
export function timeToPathProgress(
  timeProgress: number,
  cp: SpeedCurveControlPoints
): number {
  if (timeProgress <= 0) return 0
  if (timeProgress >= 1) return 1

  const [p1, p2] = cp
  const p1x = p1.x, p1y = p1.y
  const p2x = p2.x, p2y = p2.y

  // 牛顿法求 t
  let t = timeProgress
  for (let i = 0; i < 12; i++) {
    const y = 3 * (1 - t) ** 2 * t * p1y + 3 * (1 - t) * t ** 2 * p2y + t ** 3
    const dy = 3 * (1 - t) ** 2 * p1y + 6 * (1 - t) * t * (p2y - p1y) + 3 * t ** 2 * (1 - p2y)
    if (Math.abs(y - timeProgress) < 0.0001) break
    if (Math.abs(dy) < 1e-10) break
    t -= (y - timeProgress) / dy
    t = Math.max(0, Math.min(1, t))
  }

  // bezier_x(t)
  return 3 * (1 - t) ** 2 * t * p1x + 3 * (1 - t) * t ** 2 * p2x + t ** 3
}

// ============================================================
//  路径插值
// ============================================================

/** 沿点序列在给定进度 [0,1] 处插值 */
export function interpolatePath(
  points: Position[],
  progress: number
): Position {
  if (points.length === 0) return { x: 0, y: 0 }
  if (points.length === 1) return points[0]
  if (progress <= 0) return points[0]
  if (progress >= 1) return points[points.length - 1]

  let totalLength = 0
  const segLengths: number[] = []
  for (let i = 0; i < points.length - 1; i++) {
    const dx = points[i + 1].x - points[i].x
    const dy = points[i + 1].y - points[i].y
    const len = Math.sqrt(dx * dx + dy * dy)
    segLengths.push(len)
    totalLength += len
  }

  const targetDist = progress * totalLength
  let accumulated = 0
  for (let i = 0; i < segLengths.length; i++) {
    if (accumulated + segLengths[i] >= targetDist) {
      const segProgress = (targetDist - accumulated) / segLengths[i]
      return {
        x: points[i].x + (points[i + 1].x - points[i].x) * segProgress,
        y: points[i].y + (points[i + 1].y - points[i].y) * segProgress,
      }
    }
    accumulated += segLengths[i]
  }

  return points[points.length - 1]
}

/** 简化路径（Douglas-Peucker） */
export function simplifyPath(
  points: Position[],
  epsilon = 3
): Position[] {
  if (points.length <= 2) return points
  let maxDist = 0
  let maxIndex = 0
  const first = points[0]
  const last = points[points.length - 1]

  for (let i = 1; i < points.length - 1; i++) {
    const dist = perpendicularDist(points[i], first, last)
    if (dist > maxDist) {
      maxDist = dist
      maxIndex = i
    }
  }

  if (maxDist > epsilon) {
    const left = simplifyPath(points.slice(0, maxIndex + 1), epsilon)
    const right = simplifyPath(points.slice(maxIndex), epsilon)
    return [...left.slice(0, -1), ...right]
  }

  return [first, last]
}

function distance(a: Position, b: Position): number {
  return Math.hypot(a.x - b.x, a.y - b.y)
}

function removeClosePoints(points: Position[], minDistance = 3): Position[] {
  if (points.length <= 2) return points

  const filtered: Position[] = [points[0]]
  for (let i = 1; i < points.length - 1; i++) {
    if (distance(filtered[filtered.length - 1], points[i]) >= minDistance) {
      filtered.push(points[i])
    }
  }

  const last = points[points.length - 1]
  if (distance(filtered[filtered.length - 1], last) > 0) filtered.push(last)
  return filtered
}

function chaikinSmoothPath(points: Position[], iterations = 2): Position[] {
  if (points.length <= 2) return points

  let smoothed = points
  for (let i = 0; i < iterations; i++) {
    const next: Position[] = [smoothed[0]]

    for (let j = 0; j < smoothed.length - 1; j++) {
      const p0 = smoothed[j]
      const p1 = smoothed[j + 1]
      next.push(
        { x: p0.x * 0.75 + p1.x * 0.25, y: p0.y * 0.75 + p1.y * 0.25 },
        { x: p0.x * 0.25 + p1.x * 0.75, y: p0.y * 0.25 + p1.y * 0.75 }
      )
    }

    next.push(smoothed[smoothed.length - 1])
    smoothed = next
  }

  return smoothed
}

export function prepareMotionPath(points: Position[]): Position[] {
  if (points.length <= 2) return points

  const denoised = removeClosePoints(points, 3)
  const simplified = simplifyPath(denoised, 2)
  return chaikinSmoothPath(simplified, 2)
}

export function getMotionPath(motion: EntityMotion): Position[] {
  return motion.pathVersion === 2
    ? motion.recordedPoints
    : prepareMotionPath(motion.recordedPoints)
}

function perpendicularDist(p: Position, a: Position, b: Position): number {
  const dx = b.x - a.x
  const dy = b.y - a.y
  const len = Math.sqrt(dx * dx + dy * dy)
  if (len === 0) return Math.sqrt((p.x - a.x) ** 2 + (p.y - a.y) ** 2)
  return Math.abs(dy * p.x - dx * p.y + b.x * a.y - b.y * a.x) / len
}

export function getTransitionTimeRange(
  transition: Transition,
  keyframes: Keyframe[]
): { start: number; end: number } | null {
  const from = keyframes.find((kf) => kf.id === transition.fromKeyframeId)
  const to = keyframes.find((kf) => kf.id === transition.toKeyframeId)
  if (!from || !to || from.timeOffset === to.timeOffset) return null

  return {
    start: Math.min(from.timeOffset, to.timeOffset),
    end: Math.max(from.timeOffset, to.timeOffset),
  }
}

// ============================================================
//  飞猫线约束
// ============================================================

export function constrainToCatapultLine(
  pos: Position,
  isAircraft: boolean,
  team: 'red' | 'blue',
  catapultLines: { team: string; points: [Position, Position] }[]
): Position {
  if (!isAircraft) return pos

  const teamLines = catapultLines.filter((l) => l.team === team)
  if (teamLines.length === 0) return pos

  let nearest = pos
  let nearestDist = Infinity

  for (const line of teamLines) {
    const [p1, p2] = line.points
    const dx = p2.x - p1.x
    const dy = p2.y - p1.y
    const lenSq = dx * dx + dy * dy
    if (lenSq === 0) continue

    let t = ((pos.x - p1.x) * dx + (pos.y - p1.y) * dy) / lenSq
    t = Math.max(0, Math.min(1, t))

    const projX = p1.x + t * dx
    const projY = p1.y + t * dy
    const dist = (pos.x - projX) ** 2 + (pos.y - projY) ** 2

    if (dist < nearestDist) {
      nearestDist = dist
      nearest = { x: projX, y: projY }
    }
  }

  return nearest
}

// ============================================================
//  核心：给定任意时间 → 计算全场面貌
// ============================================================

/**
 * 给定时间点和关键帧/过渡数据，计算所有实体在那个时刻的快照。
 *
 * 这是整个时间轴系统的**唯一真实来源**——
 * 任何时候想知道"场面该是什么样子"，都调用这个函数。
 */
export function computeSnapshotAt(
  time: number,
  keyframes: Keyframe[],
  transitions: Transition[]
): { snapshot: Record<string, EntitySnapshot>; surroundingKeyframes: { prev: Keyframe | null; next: Keyframe | null } } {
  // 1. 排序关键帧
  const sorted = [...keyframes].sort((a, b) => a.timeOffset - b.timeOffset)

  if (sorted.length === 0) {
    return { snapshot: {}, surroundingKeyframes: { prev: null, next: null } }
  }

  // 2. 找到前后关键帧
  let prevKf: Keyframe | null = sorted[0]
  let nextKf: Keyframe | null = sorted[sorted.length - 1]

  for (let i = 0; i < sorted.length - 1; i++) {
    if (time >= sorted[i].timeOffset && time < sorted[i + 1].timeOffset) {
      prevKf = sorted[i]
      nextKf = sorted[i + 1]
      break
    }
  }

  // 3. 时间在第一个关键帧之前
  if (time <= sorted[0].timeOffset) {
    return {
      snapshot: { ...sorted[0].states },
      surroundingKeyframes: { prev: sorted[0], next: sorted.length > 1 ? sorted[1] : null },
    }
  }

  // 4. 时间在最后一个关键帧之后
  if (time >= sorted[sorted.length - 1].timeOffset) {
    return {
      snapshot: { ...sorted[sorted.length - 1].states },
      surroundingKeyframes: { prev: sorted.length > 1 ? sorted[sorted.length - 2] : null, next: sorted[sorted.length - 1] },
    }
  }

  if (!prevKf || !nextKf) {
    return { snapshot: {}, surroundingKeyframes: { prev: null, next: null } }
  }

  // 5. 在中间：插值
  const rawProgress = (time - prevKf.timeOffset) / (nextKf.timeOffset - prevKf.timeOffset)
  const progress = Math.max(0, Math.min(1, rawProgress))

  // 5a. 找对应的过渡段
  const transition = transitions.find(
    (t) => t.fromKeyframeId === prevKf!.id && t.toKeyframeId === nextKf!.id
  )
  const transitionRanges = transitions
    .map((tr) => ({ transition: tr, range: getTransitionTimeRange(tr, sorted) }))
    .filter((item): item is { transition: Transition; range: { start: number; end: number } } => item.range !== null)

  const allEntityIds = new Set([
    ...Object.keys(prevKf.states),
    ...Object.keys(nextKf.states),
  ])

  const result: Record<string, EntitySnapshot> = {}

  for (const entityId of allEntityIds) {
    const prevState = prevKf.states[entityId]
    const nextState = nextKf.states[entityId]

    if (!prevState || !nextState) {
      result[entityId] = prevState || nextState
      continue
    }

    // 有自定义运动路径？
    let motion = transition?.motions[entityId] ?? null
    let motionProgress = progress

    if (!motion) {
      const spanning = transitionRanges
        .filter(({ transition: tr, range }) =>
          tr.motions[entityId] &&
          time >= range.start &&
          time <= range.end
        )
        .sort((a, b) => (a.range.end - a.range.start) - (b.range.end - b.range.start))[0]

      if (spanning) {
        motion = spanning.transition.motions[entityId]
        motionProgress = (time - spanning.range.start) / (spanning.range.end - spanning.range.start)
      }
    }

    let interpolated: EntitySnapshot

    if (motion && motion.recordedPoints.length >= 2) {
      // 用路径 + 速度曲线
      const pathProgress = timeToPathProgress(Math.max(0, Math.min(1, motionProgress)), motion.speedCurve)
      const pos = interpolatePath(getMotionPath(motion), pathProgress)
      interpolated = lerpSnapshot(prevState, nextState, progress, pos)
    } else {
      // 线性插值
      interpolated = lerpSnapshot(prevState, nextState, progress, null)
    }

    result[entityId] = interpolated
  }

  return { snapshot: result, surroundingKeyframes: { prev: prevKf, next: nextKf } }
}

function lerpSnapshot(
  a: EntitySnapshot,
  b: EntitySnapshot,
  t: number,
  forcedPos: Position | null
): EntitySnapshot {
  return {
    x: forcedPos?.x ?? a.x + (b.x - a.x) * t,
    y: forcedPos?.y ?? a.y + (b.y - a.y) * t,
    hp: a.hp + (b.hp - a.hp) * t,
    level: t < 0.5 ? a.level : b.level,  // 整数属性，拐点切换
    status: t < 0.5 ? a.status : b.status,
  }
}
