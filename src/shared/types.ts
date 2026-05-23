// ========== 基础类型 ==========

export type Team = 'red' | 'blue'
export type Status = 'alive' | 'dead'

export interface Position {
  x: number
  y: number
}

// ========== 实体定义（静态，不随时间变化） ==========

export type RobotRole = 'hero' | 'infantry' | 'engineer' | 'sentry' | 'aircraft'
export type BuildingRole = 'base' | 'outpost'

export interface RobotDefinition {
  id: string
  type: 'robot'
  role: RobotRole
  team: Team
  label: string
  maxHp: number
}

export interface BuildingDefinition {
  id: string
  type: 'building'
  role: BuildingRole
  team: Team
  label: string
  maxHp: number
}

export type EntityDefinition = RobotDefinition | BuildingDefinition

// ========== 实体快照（随时间变化的状态） ==========

/** 一个实体在某个时刻的完整状态 */
export interface EntitySnapshot {
  x: number
  y: number
  hp: number
  level: number       // 机器人等级（1-3）
  status: Status      // 存活/被毁（主要是建筑）
}

// ========== 关键帧体系 ==========

/**
 * 关键帧：记录了 ALL 实体在某个时刻的完整快照。
 * 这是时间轴的核心——任何时候你都能靠关键帧确定"场面状态"。
 * 关键帧按 timeOffset 严格排序。
 */
export interface Keyframe {
  id: string
  timeOffset: number  // 从 0 开始的毫秒偏移
  states: Record<string, EntitySnapshot>  // entityId → 快照
}

// ========== 运动路径 ==========

/**
 * 贝塞尔控制点：定义速度曲线。
 * 曲线从 (0,0) 到 (1,1)，
 * X 轴 = 时间进度，Y 轴 = 路径进度。
 * 对角线 = 匀速，上凸 = 先快后慢，下凸 = 先慢后快。
 */
export type SpeedCurveControlPoints = [Position, Position]

/** 单个实体的运动记录 */
export interface EntityMotion {
  /** 鼠标拖拽录制的原始路径点（简化后） */
  recordedPoints: Position[]
  /** 路径处理版本。2 表示已做去噪、简化和平滑。 */
  pathVersion?: 2
  /** 这段移动的持续时间（毫秒） */
  duration: number
  /** 速度曲线控制点 */
  speedCurve: SpeedCurveControlPoints
}

/**
 * 过渡：关联在两个关键帧之间，记录哪些实体"怎么从 A 走到 B"。
 * 过渡是可选的——没有过渡时，实体在两个关键帧间线性插值。
 * 过渡只记录"有自定义移动路径"的实体，
 * 其余实体仍用线性插值处理。
 */
export interface Transition {
  id: string
  fromKeyframeId: string
  toKeyframeId: string
  /** 有自定义路径的实体及其运动数据 */
  motions: Record<string, EntityMotion>
}

// ========== 比赛配置 ==========

export interface DartInfo {
  remainingShots: number
  damageToOutpost: number  // A
  damageToBase: number     // B
}

export interface CatapultLine {
  id: string
  team: Team
  label: string
  points: [Position, Position]
}

// ========== 批量录制模式 ==========

/**
 * 批量录制模式：用户右键选中一段时间段后进入的模式。
 * 在模式中多次拖拽不同机器人，退出时一次性固化为一个过渡段。
 */
export interface RecordingMode {
  rangeStart: number
  rangeEnd: number
  /** 已录制的实体运动（拖拽完成后累积） */
  pendingMotions: Record<string, EntityMotion>
  /** 已录制实体的当前末端位置（用于实时显示） */
  pendingPositions: Record<string, Position>
  /** 已录制过的实体 ID 列表 */
  recordedEntityIds: string[]
}

// ========== 完整战术方案 ==========

export interface TacticsPlan {
  version: string
  name: string
  matchDuration: number  // 默认 7 * 60 * 1000 ms
  /** 实体定义（静态信息，不随时间变） */
  entities: EntityDefinition[]
  /** 关键帧序列（已按 timeOffset 排序） */
  keyframes: Keyframe[]
  /** 过度段（可选，附加在关键帧对之间） */
  transitions: Transition[]
  /** 比赛配置 */
  dartInfo: Record<Team, DartInfo>
  catapultLines: CatapultLine[]
  /** 地图图片路径 */
  mapImagePath?: string
  /** 元数据 */
  createdAt: string
  updatedAt: string
}

// ========== IPC ==========

export const IPC_CHANNELS = {
  SAVE_PLAN: 'plan:save',
  LOAD_PLAN: 'plan:load',
  LIST_PLANS: 'plan:list',
} as const

// ========== 辅助常量 ==========

export const MATCH_DURATION_MS = 7 * 60 * 1000 // 7 分钟

export function makeDefaultSnapshot(definition: EntityDefinition): EntitySnapshot {
  return {
    x: 0,
    y: 0,
    hp: definition.maxHp,
    level: 1,
    status: 'alive',
  }
}
