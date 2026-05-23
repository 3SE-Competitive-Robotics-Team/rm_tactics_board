import React from 'react'
import { Clock, FolderOpen, Play, Pause, File, FileText } from 'lucide-react'
import { formatTime } from '../lib/utils'
import { useStore } from '../store/useStore'
import { MATCH_DURATION_MS } from '@shared/types'
import { rmuc2026Assets } from '../assets/robomaster-2026'

interface TopBarProps {
  onOpenSaveLoad: () => void
}

export function TopBar({ onOpenSaveLoad }: TopBarProps) {
  const currentTime = useStore((s) => s.currentTime)
  const playing = useStore((s) => s.playing)
  const togglePlay = useStore((s) => s.togglePlay)
  const planName = useStore((s) => s.planName)

  return (
    <div className="flex items-center justify-between px-4 py-2 bg-zinc-900 border-b border-zinc-800">
      <div className="flex items-center gap-2">
        <File className="w-4 h-4 text-rm-gold" />
        <span className="text-sm font-semibold text-zinc-200">RoboMaster 战术板</span>
        <span className="text-xs text-zinc-500 ml-2">|</span>
        <span className="text-xs text-zinc-400">{planName}</span>
      </div>

      <div className="flex items-center gap-3">
        <Clock className="w-4 h-4 text-zinc-400" />
        <div className="flex items-baseline gap-1 font-mono">
          <span className={`text-xl font-bold tabular-nums ${playing ? 'text-rm-gold' : 'text-zinc-200'}`}>
            {formatTime(currentTime)}
          </span>
          <span className="text-sm text-zinc-500">/ {formatTime(MATCH_DURATION_MS)}</span>
        </div>
        <button
          onClick={togglePlay}
          className="flex items-center justify-center w-8 h-8 rounded-md bg-zinc-800 hover:bg-zinc-700 transition-colors"
          title={playing ? '暂停' : '播放'}
        >
          {playing ? <Pause className="w-4 h-4 text-zinc-300" /> : <Play className="w-4 h-4 text-zinc-300" />}
        </button>
      </div>

      <div className="flex items-center gap-2">
        <button
          onClick={() => window.open(rmuc2026Assets.rulesPdfUrl, '_blank')}
          className="flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-md bg-zinc-800 hover:bg-zinc-700 text-zinc-300 transition-colors"
          title={rmuc2026Assets.rulesTitle}
        >
          <FileText className="w-3.5 h-3.5" />
          规则 PDF
        </button>
        <button
          onClick={onOpenSaveLoad}
          className="flex items-center gap-1.5 px-3 py-1.5 text-xs rounded-md bg-zinc-800 hover:bg-zinc-700 text-zinc-300 transition-colors"
        >
          <FolderOpen className="w-3.5 h-3.5" />
          打开 / 保存
        </button>
      </div>
    </div>
  )
}
