import { create } from 'zustand'
import type {
  EntityDefinition,
  RobotDefinition,
  BuildingDefinition,
  Keyframe,
  Transition,
  EntitySnapshot,
  Position,
  EntityMotion,
  SpeedCurveControlPoints,
  CatapultLine,
  DartInfo,
  TacticsPlan,
  Team,
  RecordingMode,
} from '@shared/types'
import { MATCH_DURATION_MS } from '@shared/types'
import {
  prepareMotionPath,
  computeSnapshotAt,
} from '../lib/utils'
import { rmuc2026Assets, rmuc2026Hp } from '../assets/robomaster-2026'

// ============================================================
//  默认实体布局
// ============================================================

function createDefaultEntities(): EntityDefinition[] {
  const buildingDefs: BuildingDefinition[] = [
    { id: 'red-base', type: 'building', role: 'base', team: 'red', label: '基地', maxHp: rmuc2026Hp.base },
    { id: 'red-outpost', type: 'building', role: 'outpost', team: 'red', label: '前哨站', maxHp: rmuc2026Hp.outpost },
    { id: 'blue-base', type: 'building', role: 'base', team: 'blue', label: '基地', maxHp: rmuc2026Hp.base },
    { id: 'blue-outpost', type: 'building', role: 'outpost', team: 'blue', label: '前哨站', maxHp: rmuc2026Hp.outpost },
  ]

  const robotDefs: RobotDefinition[] = []
  const roles: { role: RobotDefinition['role']; label: string; maxHp: number }[] = [
    { role: 'hero', label: '英雄', maxHp: rmuc2026Hp.heroRemotePriorityLevel1 },
    { role: 'infantry', label: '步兵1', maxHp: rmuc2026Hp.infantryHpPriorityLevel1 },
    { role: 'infantry', label: '步兵2', maxHp: rmuc2026Hp.infantryHpPriorityLevel1 },
    { role: 'engineer', label: '工程', maxHp: rmuc2026Hp.engineer },
    { role: 'sentry', label: '哨兵', maxHp: rmuc2026Hp.sentryAuto },
    { role: 'aircraft', label: '飞机', maxHp: 250 },
  ]

  for (const r of roles) {
    const roleId = r.role === 'infantry' ? `${r.role}-${r.label}` : r.role
    robotDefs.push({ id: `red-${roleId}`, type: 'robot', role: r.role, team: 'red', label: r.label, maxHp: r.maxHp })
    robotDefs.push({ id: `blue-${roleId}`, type: 'robot', role: r.role, team: 'blue', label: r.label, maxHp: r.maxHp })
  }

  return [...robotDefs, ...buildingDefs]
}

function defaultPositions(): Record<string, Position> {
  return {
    'red-hero':            { x: 205, y: 340 },
    'red-infantry-步兵1':   { x: 185, y: 400 },
    'red-infantry-步兵2':   { x: 230, y: 285 },
    'red-engineer':        { x: 260, y: 360 },
    'red-sentry':          { x: 150, y: 360 },
    'red-aircraft':        { x: 130, y: 95 },
    'red-base':            { x: 140, y: 355 },
    'red-outpost':         { x: 370, y: 355 },
    'blue-hero':           { x: 1080, y: 340 },
    'blue-infantry-步兵1':  { x: 1100, y: 400 },
    'blue-infantry-步兵2':  { x: 1055, y: 285 },
    'blue-engineer':       { x: 1025, y: 360 },
    'blue-sentry':         { x: 1135, y: 360 },
    'blue-aircraft':       { x: 1155, y: 615 },
    'blue-base':           { x: 1145, y: 355 },
    'blue-outpost':        { x: 915, y: 355 },
  }
}

function createCatapultLines(): CatapultLine[] {
  return [
    { id: 'red-catapult', team: 'red', label: '飞猫', points: [{ x: 55, y: 95 }, { x: 520, y: 95 }] },
    { id: 'blue-catapult', team: 'blue', label: '飞猫', points: [{ x: 765, y: 615 }, { x: 1230, y: 615 }] },
  ]
}

function buildInitialKeyframe(entities: EntityDefinition[], positions: Record<string, Position>): Keyframe {
  const states: Record<string, EntitySnapshot> = {}
  for (const e of entities) {
    const pos = positions[e.id] || { x: 400, y: 300 }
    states[e.id] = { x: pos.x, y: pos.y, hp: e.maxHp, level: 1, status: 'alive' }
  }
  return { id: 'kf-0', timeOffset: 0, states }
}

// ============================================================
//  接口
// ============================================================

export interface DragRecord {
  entityId: string
  path: Position[]
}

interface AppState {
  entities: EntityDefinition[]
  catapultLines: CatapultLine[]
  dartInfo: Record<Team, DartInfo>
  keyframes: Keyframe[]
  transitions: Transition[]
  currentTime: number
  playing: boolean
  playbackRate: number
  selectedEntityId: string | null
  planName: string
  mapImagePath: string | null
  activeDrags: DragRecord[]
  recordingMode: RecordingMode | null

  // 计算任意时间点的全幅快照
  getSnapshotAt: (time: number) => Record<string, EntitySnapshot>

  // 时间轴
  setTime: (time: number) => void
  togglePlay: () => void
  tick: (deltaMs: number) => void

  // 选中
  selectEntity: (id: string | null) => void

  // 关键帧
  addKeyframeAtCurrentTime: () => void
  deleteKeyframe: (id: string) => void
  goToKeyframe: (index: number) => void

  // 属性编辑（自动在最近的关键帧上修改）
  updateEntityProperty: (entityId: string, updates: Partial<EntitySnapshot>) => void

  // 拖拽
  startDrag: (entityId: string) => void
  updateDrag: (entityId: string, pos: Position) => void
  endDrag: (entityId: string, duration: number) => void

  // 批量录制模式
  enterRecordingRange: (start: number, end: number) => void
  recordEntityMotionInMode: (entityId: string, path: Position[], duration: number) => void
  exitRecordingMode: () => void
  cancelRecordingMode: () => void

  // 曲线编辑
  updateTransitionCurve: (transitionId: string, entityId: string, controlPoints: SpeedCurveControlPoints) => void
  updateTransitionDuration: (transitionId: string, duration: number) => void

  // 配置
  setDartInfo: (team: Team, info: Partial<DartInfo>) => void
  setCatapultLines: (lines: CatapultLine[]) => void
  setMapImage: (path: string) => void
  setPlanName: (name: string) => void

  // 方案管理
  getPlan: () => TacticsPlan
  loadPlan: (plan: TacticsPlan) => void
  resetPlan: () => void
}

// ============================================================
//  初始化
// ============================================================

const initEntities = createDefaultEntities()
const initKeyframe = buildInitialKeyframe(initEntities, defaultPositions())

export const useStore = create<AppState>((set, get) => ({
  entities: initEntities,
  catapultLines: createCatapultLines(),
  dartInfo: {
    red: { remainingShots: 4, damageToOutpost: 500, damageToBase: 250 },
    blue: { remainingShots: 4, damageToOutpost: 500, damageToBase: 250 },
  },
  keyframes: [initKeyframe],
  transitions: [],
  currentTime: 0,
  playing: false,
  playbackRate: 1,
  selectedEntityId: null,
  planName: '未命名战术方案',
  mapImagePath: rmuc2026Assets.fieldTopViewUrl,
  activeDrags: [],
  recordingMode: null,

  getSnapshotAt: (time) =>
    computeSnapshotAt(time, get().keyframes, get().transitions).snapshot,

  // 时间轴
  setTime: (time) => set({ currentTime: Math.max(0, Math.min(time, MATCH_DURATION_MS)) }),
  togglePlay: () => set((s) => ({ playing: !s.playing })),
  tick: (deltaMs) =>
    set((s) => {
      if (!s.playing) return s
      const nt = s.currentTime + deltaMs * s.playbackRate
      return nt >= MATCH_DURATION_MS
        ? { currentTime: MATCH_DURATION_MS, playing: false }
        : { currentTime: nt }
    }),

  selectEntity: (id) => set({ selectedEntityId: id }),

  // 关键帧
  addKeyframeAtCurrentTime: () =>
    set((s) => {
      const snap = computeSnapshotAt(s.currentTime, s.keyframes, s.transitions).snapshot
      const existing = s.keyframes.find((k) => Math.abs(k.timeOffset - s.currentTime) < 50)
      if (existing) {
        return { keyframes: s.keyframes.map((k) => (k.id === existing.id ? { ...k, states: { ...snap } } : k)) }
      }
      const nk: Keyframe = { id: `kf-${Date.now()}`, timeOffset: s.currentTime, states: { ...snap } }
      return { keyframes: [...s.keyframes, nk].sort((a, b) => a.timeOffset - b.timeOffset) }
    }),

  deleteKeyframe: (id) =>
    set((s) => {
      if (s.keyframes.length <= 1) return s
      return {
        keyframes: s.keyframes.filter((k) => k.id !== id),
        transitions: s.transitions.filter((t) => t.fromKeyframeId !== id && t.toKeyframeId !== id),
      }
    }),

  goToKeyframe: (index) =>
    set((s) => {
      const kf = s.keyframes[index]
      return kf ? { currentTime: kf.timeOffset } : s
    }),

  // 属性编辑
  updateEntityProperty: (entityId, updates) =>
    set((s) => {
      const snap = computeSnapshotAt(s.currentTime, s.keyframes, s.transitions).snapshot
      const existing = s.keyframes.find((k) => Math.abs(k.timeOffset - s.currentTime) < 50)
      if (existing) {
        return {
          keyframes: s.keyframes.map((k) =>
            k.id === existing.id ? { ...k, states: { ...k.states, [entityId]: { ...k.states[entityId], ...updates } } } : k
          ),
        }
      }
      const nk: Keyframe = {
        id: `kf-${Date.now()}`,
        timeOffset: s.currentTime,
        states: { ...snap, [entityId]: { ...snap[entityId], ...updates } },
      }
      return { keyframes: [...s.keyframes, nk].sort((a, b) => a.timeOffset - b.timeOffset) }
    }),

  // 拖拽
  startDrag: (entityId) =>
    set((s) => {
      const snap = computeSnapshotAt(s.currentTime, s.keyframes, s.transitions).snapshot
      const pos = snap[entityId]
      return {
        activeDrags: [...s.activeDrags.filter((d) => d.entityId !== entityId), { entityId, path: pos ? [{ x: pos.x, y: pos.y }] : [] }],
      }
    }),

  updateDrag: (entityId, pos) =>
    set((s) => ({
      activeDrags: s.activeDrags.map((d) => (d.entityId === entityId ? { ...d, path: [...d.path, pos] } : d)),
    })),

  endDrag: (entityId, duration) =>
    set((s) => {
      const drag = s.activeDrags.find((d) => d.entityId === entityId)
      if (!drag || drag.path.length < 2) {
        return { activeDrags: s.activeDrags.filter((d) => d.entityId !== entityId) }
      }

      const path = prepareMotionPath(drag.path)
      const lastPos = path[path.length - 1]
      const snap = computeSnapshotAt(s.currentTime, s.keyframes, s.transitions).snapshot
      const sorted = [...s.keyframes].sort((a, b) => a.timeOffset - b.timeOffset)
      let prevKf = sorted[0]
      for (const kf of sorted) {
        if (kf.timeOffset <= s.currentTime) prevKf = kf
      }

      const nk: Keyframe = {
        id: `kf-${Date.now()}`,
        timeOffset: s.currentTime,
        states: { ...snap, [entityId]: { ...snap[entityId], x: lastPos.x, y: lastPos.y } },
      }
      const nkfs = [...s.keyframes, nk].sort((a, b) => a.timeOffset - b.timeOffset)

      const motion: EntityMotion = {
        recordedPoints: path,
        pathVersion: 2,
        duration,
        speedCurve: [{ x: 0.25, y: 0.1 }, { x: 0.75, y: 0.9 }],
      }
      const tr: Transition = { id: `tr-${Date.now()}`, fromKeyframeId: prevKf.id, toKeyframeId: nk.id, motions: { [entityId]: motion } }

      return { keyframes: nkfs, transitions: [...s.transitions, tr], activeDrags: s.activeDrags.filter((d) => d.entityId !== entityId) }
    }),

  // ----- 批量录制模式 -----
  enterRecordingRange: (start, end) =>
    set({
      currentTime: start,
      recordingMode: {
        rangeStart: start,
        rangeEnd: end,
        pendingMotions: {},
        pendingPositions: {},
        recordedEntityIds: [],
      },
    }),

  recordEntityMotionInMode: (entityId, path, duration) =>
    set((s) => {
      if (!s.recordingMode) return s
      const preparedPath = prepareMotionPath(path)
      const endPos = preparedPath[preparedPath.length - 1]
      const motion: EntityMotion = {
        recordedPoints: preparedPath,
        pathVersion: 2,
        duration,
        speedCurve: [{ x: 0.25, y: 0.1 }, { x: 0.75, y: 0.9 }],
      }
      return {
        recordingMode: {
          ...s.recordingMode,
          pendingMotions: { ...s.recordingMode.pendingMotions, [entityId]: motion },
          pendingPositions: { ...s.recordingMode.pendingPositions, [entityId]: endPos },
          recordedEntityIds: s.recordingMode.recordedEntityIds.includes(entityId)
            ? s.recordingMode.recordedEntityIds
            : [...s.recordingMode.recordedEntityIds, entityId],
        },
      }
    }),

  exitRecordingMode: () =>
    set((s) => {
      const mode = s.recordingMode
      if (!mode) return s

      // 1. 在 rangeStart 处创建/复用关键帧
      const snapshotAtStart = computeSnapshotAt(mode.rangeStart, s.keyframes, s.transitions).snapshot
      const existingStart = s.keyframes.find((k) => Math.abs(k.timeOffset - mode.rangeStart) < 100)
      const startKf: Keyframe = existingStart ?? {
        id: `kf-${Date.now()}`,
        timeOffset: mode.rangeStart,
        states: { ...snapshotAtStart },
      }

      // 2. 在 rangeEnd 处创建关键帧，覆盖已录制实体的终点位置
      const snapshotAtEnd = computeSnapshotAt(mode.rangeEnd, s.keyframes, s.transitions).snapshot
      for (const [eid, motion] of Object.entries(mode.pendingMotions)) {
        const endPos = motion.recordedPoints[motion.recordedPoints.length - 1]
        if (endPos && snapshotAtEnd[eid]) {
          snapshotAtEnd[eid] = { ...snapshotAtEnd[eid], x: endPos.x, y: endPos.y }
        }
      }
      const existingEnd = s.keyframes.find((k) => Math.abs(k.timeOffset - mode.rangeEnd) < 100)
      const endKf: Keyframe = existingEnd
        ? { ...existingEnd, states: { ...existingEnd.states, ...snapshotAtEnd } }
        : {
        id: `kf-${Date.now() + 1}`,
        timeOffset: mode.rangeEnd,
        states: { ...snapshotAtEnd },
      }

      // 3. 创建过渡段（如果相同起止点已有过渡则合并）
      const existingTrIdx = s.transitions.findIndex(
        (t) => t.fromKeyframeId === startKf.id && t.toKeyframeId === endKf.id
      )
      const newMotions = { ...mode.pendingMotions }
      let newTransitions = [...s.transitions]

      if (existingTrIdx >= 0) {
        const existing = newTransitions[existingTrIdx]
        newTransitions[existingTrIdx] = {
          ...existing,
          motions: { ...existing.motions, ...newMotions },
        }
      } else {
        const tr: Transition = {
          id: `tr-${Date.now()}`,
          fromKeyframeId: startKf.id,
          toKeyframeId: endKf.id,
          motions: newMotions,
        }
        newTransitions.push(tr)
      }

      // 4. 组装关键帧
      let newKeyframes = [...s.keyframes]
      if (!existingStart) {
        newKeyframes.push(startKf)
      }
      if (existingEnd) {
        newKeyframes = newKeyframes.map((kf) => (kf.id === existingEnd.id ? endKf : kf))
      } else {
        newKeyframes.push(endKf)
      }
      newKeyframes.sort((a, b) => a.timeOffset - b.timeOffset)

      return {
        recordingMode: null,
        keyframes: newKeyframes,
        transitions: newTransitions,
      }
    }),

  cancelRecordingMode: () => set({ recordingMode: null }),

  // 曲线编辑
  updateTransitionCurve: (transitionId, entityId, controlPoints) =>
    set((s) => ({
      transitions: s.transitions.map((t) =>
        t.id === transitionId && t.motions[entityId]
          ? { ...t, motions: { ...t.motions, [entityId]: { ...t.motions[entityId], speedCurve: controlPoints } } }
          : t
      ),
    })),

  updateTransitionDuration: (transitionId, duration) =>
    set((s) => ({
      transitions: s.transitions.map((t) => {
        if (t.id !== transitionId) return t
        const updated: Record<string, EntityMotion> = {}
        for (const [eid, m] of Object.entries(t.motions)) {
          updated[eid] = { ...m, duration }
        }
        return { ...t, motions: updated }
      }),
    })),

  // 配置
  setDartInfo: (team, info) => set((s) => ({ dartInfo: { ...s.dartInfo, [team]: { ...s.dartInfo[team], ...info } } })),
  setCatapultLines: (lines) => set({ catapultLines: lines }),
  setMapImage: (path) => set({ mapImagePath: path }),
  setPlanName: (name) => set({ planName: name }),

  // 方案管理
  getPlan: () => {
    const s = get()
    return {
      version: '1.0.0', name: s.planName, matchDuration: MATCH_DURATION_MS,
      entities: s.entities, keyframes: s.keyframes, transitions: s.transitions,
      dartInfo: s.dartInfo, catapultLines: s.catapultLines, mapImagePath: s.mapImagePath ?? undefined,
      createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
    }
  },

  loadPlan: (plan) => set({
    planName: plan.name, entities: plan.entities, keyframes: plan.keyframes,
    transitions: plan.transitions, dartInfo: plan.dartInfo, catapultLines: plan.catapultLines,
    mapImagePath: plan.mapImagePath ?? rmuc2026Assets.fieldTopViewUrl, currentTime: 0, playing: false,
    selectedEntityId: null, activeDrags: [],
  }),

  resetPlan: () => {
    const entities = createDefaultEntities()
    const kf = buildInitialKeyframe(entities, defaultPositions())
    return {
      entities, keyframes: [kf], transitions: [], catapultLines: createCatapultLines(),
      dartInfo: { red: { remainingShots: 4, damageToOutpost: 500, damageToBase: 250 }, blue: { remainingShots: 4, damageToOutpost: 500, damageToBase: 250 } },
      currentTime: 0, playing: false, selectedEntityId: null, planName: '未命名战术方案', activeDrags: [], mapImagePath: rmuc2026Assets.fieldTopViewUrl,
    }
  },
}))
