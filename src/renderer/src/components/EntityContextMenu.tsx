import React, { useEffect, useRef } from 'react'
import { useStore } from '../store/useStore'
import type { EntityDefinition, RobotDefinition, BuildingDefinition, EntitySnapshot } from '@shared/types'

interface EntityContextMenuProps {
  entity: EntityDefinition
  x: number
  y: number
  onClose: () => void
}

export function EntityContextMenu({ entity, x, y, onClose }: EntityContextMenuProps) {
  const updateEntityProperty = useStore((s) => s.updateEntityProperty)
  const setDartInfo = useStore((s) => s.setDartInfo)
  const dartInfo = useStore((s) => s.dartInfo)
  const getSnapshotAt = useStore((s) => s.getSnapshotAt)
  const currentTime = useStore((s) => s.currentTime)
  const menuRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) onClose()
    }
    document.addEventListener('mousedown', handleClick)
    return () => document.removeEventListener('mousedown', handleClick)
  }, [onClose])

  // 获取当前状态的快照
  const snapshot = getSnapshotAt(currentTime)
  const entityState = snapshot[entity.id]
  const hp = entityState?.hp ?? entity.maxHp
  const level = entityState?.level ?? 1
  const status = entityState?.status ?? 'alive'

  const isRobot = entity.type === 'robot'
  const isBaseOrOutpost = entity.type === 'building'
  const robot = entity as RobotDefinition
  const building = entity as BuildingDefinition

  return (
    <div
      ref={menuRef}
      className="fixed z-50 w-56 rounded-lg border border-zinc-700 bg-zinc-900 shadow-xl"
      style={{ left: x, top: y }}
    >
      <div className="px-3 py-2 border-b border-zinc-700">
        <div className="flex items-center gap-2">
          <span
            className="w-3 h-3 rounded-full"
            style={{ backgroundColor: entity.team === 'red' ? '#e74c3c' : '#3498db' }}
          />
          <span className="text-sm font-semibold text-zinc-200">{entity.label}</span>
          <span className="text-xs text-zinc-500">{entity.team === 'red' ? '红方' : '蓝方'}</span>
        </div>
      </div>

      <div className="p-3 space-y-3">
        {isRobot && (
          <>
            {/* 等级 */}
            <div className="flex items-center justify-between">
              <span className="text-xs text-zinc-400">等级</span>
              <div className="flex items-center gap-1">
                {[1, 2, 3].map((lv) => (
                  <button
                    key={lv}
                    onClick={() => updateEntityProperty(entity.id, { level: lv } as Partial<EntitySnapshot>)}
                    className={`w-6 h-6 text-xs rounded ${
                      level === lv
                        ? 'bg-rm-gold text-black font-bold'
                        : 'bg-zinc-800 text-zinc-400 hover:bg-zinc-700'
                    }`}
                  >
                    {lv}
                  </button>
                ))}
              </div>
            </div>

            {/* 血量 */}
            <div className="flex items-center justify-between">
              <span className="text-xs text-zinc-400">血量</span>
              <input
                type="number"
                value={hp}
                onChange={(e) => {
                  const val = Math.max(0, parseInt(e.target.value) || 0)
                  updateEntityProperty(entity.id, { hp: val } as Partial<EntitySnapshot>)
                }}
                className="w-20 px-2 py-1 text-xs rounded bg-zinc-800 border border-zinc-700 text-zinc-200 text-right"
                min={0}
                max={robot.maxHp}
              />
            </div>
          </>
        )}

        {isBaseOrOutpost && (
          <>
            {/* 状态 */}
            <div className="flex items-center justify-between">
              <span className="text-xs text-zinc-400">状态</span>
              <div className="flex gap-1">
                <button
                  onClick={() => updateEntityProperty(entity.id, { status: 'alive' } as Partial<EntitySnapshot>)}
                  className={`px-2 py-1 text-xs rounded ${
                    status === 'alive' ? 'bg-green-700 text-green-200' : 'bg-zinc-800 text-zinc-500'
                  }`}
                >
                  存活
                </button>
                <button
                  onClick={() => updateEntityProperty(entity.id, { status: 'dead' } as Partial<EntitySnapshot>)}
                  className={`px-2 py-1 text-xs rounded ${
                    status === 'dead' ? 'bg-red-700 text-red-200' : 'bg-zinc-800 text-zinc-500'
                  }`}
                >
                  被毁
                </button>
              </div>
            </div>

            {/* 血量 */}
            <div className="flex items-center justify-between">
              <span className="text-xs text-zinc-400">血量</span>
              <input
                type="number"
                value={hp}
                onChange={(e) => {
                  const val = Math.max(0, parseInt(e.target.value) || 0)
                  updateEntityProperty(entity.id, { hp: val } as Partial<EntitySnapshot>)
                }}
                className="w-20 px-2 py-1 text-xs rounded bg-zinc-800 border border-zinc-700 text-zinc-200 text-right"
                min={0}
                max={building.maxHp}
              />
            </div>
          </>
        )}

        {/* 飞镖信息（仅基地） */}
        {isBaseOrOutpost && building.role === 'base' && (
          <div className="pt-2 border-t border-zinc-700 space-y-2">
            <span className="text-xs text-zinc-400">飞镖设置</span>
            <div className="flex items-center justify-between">
              <span className="text-xs text-zinc-500">剩余次数</span>
              <input
                type="number"
                value={dartInfo[entity.team].remainingShots}
                onChange={(e) => {
                  const val = Math.max(0, Math.min(4, parseInt(e.target.value) || 0))
                  setDartInfo(entity.team, { remainingShots: val })
                }}
                className="w-16 px-2 py-1 text-xs rounded bg-zinc-800 border border-zinc-700 text-zinc-200 text-right"
                min={0} max={4}
              />
            </div>
            <div className="flex items-center justify-between">
              <span className="text-xs text-zinc-500">对前哨站伤害</span>
              <input
                type="number"
                value={dartInfo[entity.team].damageToOutpost}
                onChange={(e) => {
                  const val = Math.max(0, parseInt(e.target.value) || 0)
                  setDartInfo(entity.team, { damageToOutpost: val })
                }}
                className="w-16 px-2 py-1 text-xs rounded bg-zinc-800 border border-zinc-700 text-zinc-200 text-right"
                min={0}
              />
            </div>
            <div className="flex items-center justify-between">
              <span className="text-xs text-zinc-500">对基地伤害</span>
              <input
                type="number"
                value={dartInfo[entity.team].damageToBase}
                onChange={(e) => {
                  const val = Math.max(0, parseInt(e.target.value) || 0)
                  setDartInfo(entity.team, { damageToBase: val })
                }}
                className="w-16 px-2 py-1 text-xs rounded bg-zinc-800 border border-zinc-700 text-zinc-200 text-right"
                min={0}
              />
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
