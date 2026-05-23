import React from 'react'
import { TopBar } from './components/TopBar'
import { MapView } from './components/MapView'
import { Timeline } from './components/Timeline'
import { SpeedCurveEditor } from './components/SpeedCurveEditor'
import { SaveLoadDialog } from './components/SaveLoadDialog'
import { useStore } from './store/useStore'

export default function App() {
  const [showSaveLoad, setShowSaveLoad] = React.useState(false)
  const [showCurveEditor, setShowCurveEditor] = React.useState(false)
  const [selectedTransitionId, setSelectedTransitionId] = React.useState<string | null>(null)
  const [showAllTransitions, setShowAllTransitions] = React.useState(false)
  const transitions = useStore((s) => s.transitions)

  React.useEffect(() => {
    if (selectedTransitionId && !transitions.some((tr) => tr.id === selectedTransitionId)) {
      setSelectedTransitionId(null)
    }
  }, [selectedTransitionId, transitions])

  return (
    <div className="flex flex-col w-full h-full bg-zinc-950">
      {/* 顶部栏 — 比赛时间、保存/加载 */}
      <TopBar onOpenSaveLoad={() => setShowSaveLoad(true)} />

      {/* 主区域：地图 */}
      <div className="flex-1 relative overflow-hidden">
        <MapView
          selectedTransitionId={selectedTransitionId}
          showAllTransitions={showAllTransitions}
        />
      </div>

      {/* 底部时间轴 */}
      <Timeline
        selectedTransitionId={selectedTransitionId}
        showAllTransitions={showAllTransitions}
        onSelectTransition={(id) => setSelectedTransitionId((current) => (current === id ? null : id))}
        onToggleShowAllTransitions={() => setShowAllTransitions((value) => !value)}
        onOpenCurveEditor={() => setShowCurveEditor(true)}
      />

      {/* 速度曲线编辑器弹窗 */}
      {showCurveEditor && (
        <SpeedCurveEditor onClose={() => setShowCurveEditor(false)} />
      )}

      {/* 保存/加载弹窗 */}
      {showSaveLoad && (
        <SaveLoadDialog onClose={() => setShowSaveLoad(false)} />
      )}
    </div>
  )
}
