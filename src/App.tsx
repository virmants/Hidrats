import { useState } from 'react'
import { lv } from './i18n/lv'
import { TabBar, type TabId } from './ui/TabBar'

const TAB_ORDER: TabId[] = ['scan', 'pantry', 'meal', 'saved', 'settings']

function Placeholder({ title }: { title: string }) {
  return (
    <main className="screen">
      <h1 className="large-title">{title}</h1>
      <div className="group">
        <div className="row secondary">{lv.comingSoon}</div>
      </div>
    </main>
  )
}

export default function App() {
  const [tab, setTab] = useState<TabId>('meal')

  return (
    <div className="app">
      {/* key= re-mounts the screen so it fades in when the tab changes */}
      <Placeholder key={tab} title={lv.titles[tab]} />
      <TabBar
        tabs={TAB_ORDER.map((id) => ({ id, label: lv.tabs[id] }))}
        current={tab}
        onChange={setTab}
      />
    </div>
  )
}
