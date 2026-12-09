import { Suspense } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import { AnimatePresence, motion } from 'motion/react'
import { Skeleton } from '../components/ui'
import CopilotPanel from '../features/copilot/CopilotPanel'
import { useUi } from '../store/live'
import AlertWatcher from './AlertWatcher'
import AssetDrawer from './AssetDrawer'
import CommandMenu from './CommandMenu'
import DemoPanel from './DemoPanel'
import Sidebar from './Sidebar'
import StaleBanner from './StaleBanner'
import TopBar from './TopBar'
import TvMode from './TvMode'

export function PageSkeleton() {
  return (
    <div className="space-y-4">
      <Skeleton className="h-9 w-64" />
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-28" />)}
      </div>
      <Skeleton className="h-80" />
    </div>
  )
}

export default function AppLayout() {
  const tv = useUi((s) => s.tvMode)
  const { pathname } = useLocation()
  return (
    <div className="app-bg min-h-screen text-slate-200">
      {!tv && <Sidebar />}
      <div className={tv ? '' : 'lg:pl-64'}>
        {!tv && <TopBar />}
        {!tv && <StaleBanner />}
        <main className={`mx-auto px-4 pt-6 pb-28 md:px-6 ${tv ? 'max-w-[1800px] text-[1.05rem]' : 'max-w-[1500px]'}`}>
          <AnimatePresence mode="wait">
            <motion.div
              key={pathname}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.25, ease: 'easeOut' }}
            >
              <Suspense fallback={<PageSkeleton />}>
                <Outlet />
              </Suspense>
            </motion.div>
          </AnimatePresence>
        </main>
      </div>
      <AlertWatcher />
      <AssetDrawer />
      <CommandMenu />
      <TvMode />
      {!tv && <DemoPanel />}
      {!tv && <CopilotPanel />}
    </div>
  )
}
