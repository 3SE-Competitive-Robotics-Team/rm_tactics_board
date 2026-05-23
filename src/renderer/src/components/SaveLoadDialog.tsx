import React, { useState, useEffect } from 'react'
import { useStore } from '../store/useStore'
import { X, Save, FolderOpen, FileText, AlertCircle, CheckCircle, Trash2 } from 'lucide-react'

interface SaveLoadDialogProps {
  onClose: () => void
}

declare global {
  interface Window {
    electronAPI: {
      savePlan: (plan: any) => Promise<{ success: boolean; filePath?: string; error?: string }>
      loadPlan: (name: string) => Promise<{ success: boolean; plan?: any; error?: string }>
      listPlans: () => Promise<{ success: boolean; plans?: string[]; error?: string }>
    }
  }
}

export function SaveLoadDialog({ onClose }: SaveLoadDialogProps) {
  const planName = useStore((s) => s.planName)
  const setPlanName = useStore((s) => s.setPlanName)
  const getPlan = useStore((s) => s.getPlan)
  const loadPlan = useStore((s) => s.loadPlan)
  const resetPlan = useStore((s) => s.resetPlan)

  const [savedPlans, setSavedPlans] = useState<string[]>([])
  const [status, setStatus] = useState<{ type: 'success' | 'error'; message: string } | null>(null)
  const [isLoading, setIsLoading] = useState(false)

  // 加载计划列表
  useEffect(() => {
    loadPlanList()
  }, [])

  async function loadPlanList() {
    try {
      const result = await window.electronAPI.listPlans()
      if (result.success && result.plans) {
        setSavedPlans(result.plans)
      }
    } catch {
      // Electron API not available in dev mode
    }
  }

  async function handleSave() {
    try {
      setIsLoading(true)
      setStatus(null)
      const plan = getPlan()
      plan.name = planName
      const result = await window.electronAPI.savePlan(plan)
      if (result.success) {
        setStatus({ type: 'success', message: '方案已保存' })
        await loadPlanList()
      } else {
        setStatus({ type: 'error', message: result.error || '保存失败' })
      }
    } catch (err) {
      // 开发模式下 Electron API 不可用，导出 JSON 供下载
      const plan = getPlan()
      plan.name = planName
      const blob = new Blob([JSON.stringify(plan, null, 2)], { type: 'application/json' })
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = `${planName}.json`
      a.click()
      URL.revokeObjectURL(url)
      setStatus({ type: 'success', message: '方案已导出下载（开发模式）' })
    } finally {
      setIsLoading(false)
    }
  }

  async function handleLoad(name: string) {
    try {
      setIsLoading(true)
      setStatus(null)
      const result = await window.electronAPI.loadPlan(name)
      if (result.success && result.plan) {
        loadPlan(result.plan)
        setStatus({ type: 'success', message: `已加载: ${name}` })
        onClose()
      } else {
        setStatus({ type: 'error', message: result.error || '加载失败' })
      }
    } catch {
      setStatus({ type: 'error', message: '加载失败（Electron API 不可用）' })
    } finally {
      setIsLoading(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm">
      <div className="bg-zinc-900 border border-zinc-700 rounded-xl shadow-2xl w-[480px] max-h-[70vh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-3 border-b border-zinc-700">
          <h2 className="text-sm font-semibold text-zinc-200">打开 / 保存战术方案</h2>
          <button
            onClick={onClose}
            className="p-1 rounded-md hover:bg-zinc-700 text-zinc-400 hover:text-zinc-200 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-4">
          {/* 保存区域 */}
          <div className="space-y-2">
            <label className="text-xs text-zinc-500 font-medium">保存当前方案</label>
            <div className="flex gap-2">
              <input
                type="text"
                value={planName}
                onChange={(e) => setPlanName(e.target.value)}
                placeholder="方案名称"
                className="flex-1 px-3 py-1.5 text-xs rounded-md bg-zinc-800 border border-zinc-700 text-zinc-200 placeholder-zinc-500"
              />
              <button
                onClick={handleSave}
                disabled={isLoading || !planName.trim()}
                className="flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-md bg-rm-gold/20 hover:bg-rm-gold/30 text-rm-gold border border-rm-gold/30 disabled:opacity-40 transition-colors"
              >
                <Save className="w-3.5 h-3.5" />
                保存
              </button>
            </div>

            <button
              onClick={() => {
                resetPlan()
                setStatus({ type: 'success', message: '已重置为新方案' })
              }}
              className="text-[11px] text-zinc-500 hover:text-zinc-300 transition-colors"
            >
              新建空白方案
            </button>
          </div>

          {/* 分隔 */}
          <div className="border-t border-zinc-800" />

          {/* 已保存方案列表 */}
          <div className="space-y-2">
            <label className="text-xs text-zinc-500 font-medium flex items-center gap-1.5">
              <FolderOpen className="w-3.5 h-3.5" />
              已保存方案
            </label>

            {savedPlans.length === 0 ? (
              <div className="text-center py-8">
                <FileText className="w-8 h-8 text-zinc-700 mx-auto mb-2" />
                <p className="text-xs text-zinc-600">暂无已保存的方案</p>
              </div>
            ) : (
              <div className="space-y-1 max-h-48 overflow-y-auto">
                {savedPlans.map((name) => (
                  <div
                    key={name}
                    className="flex items-center justify-between px-3 py-2 rounded-md bg-zinc-800/50 hover:bg-zinc-800 transition-colors group"
                  >
                    <div className="flex items-center gap-2">
                      <FileText className="w-3.5 h-3.5 text-zinc-500" />
                      <span className="text-xs text-zinc-300">{name}</span>
                    </div>
                    <button
                      onClick={() => handleLoad(name)}
                      className="px-2 py-1 text-[10px] rounded bg-zinc-700 hover:bg-zinc-600 text-zinc-400 hover:text-zinc-200 transition-colors opacity-0 group-hover:opacity-100"
                    >
                      加载
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* 状态消息 */}
          {status && (
            <div
              className={`flex items-center gap-2 px-3 py-2 rounded-md text-xs ${
                status.type === 'success'
                  ? 'bg-green-900/30 text-green-400 border border-green-800/30'
                  : 'bg-red-900/30 text-red-400 border border-red-800/30'
              }`}
            >
              {status.type === 'success' ? (
                <CheckCircle className="w-3.5 h-3.5 flex-shrink-0" />
              ) : (
                <AlertCircle className="w-3.5 h-3.5 flex-shrink-0" />
              )}
              {status.message}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
