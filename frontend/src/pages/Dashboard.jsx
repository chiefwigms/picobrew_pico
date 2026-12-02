import { useState } from 'react'
import { useQuery } from '@tanstack/react-query'
import SessionCard from '../components/dashboard/SessionCard'
import LiveGraph from '../components/dashboard/LiveGraph'
import { useBrewSessions, useFermSessions, useTiltSessions, useiSpindelSessions, useStillSessions } from '../hooks/useSessions'
import { Loader2 } from 'lucide-react'

async function fetchJSON(url) {
  const res = await fetch(url)
  if (!res.ok) throw new Error(await res.text())
  return res.json()
}

export default function Dashboard() {
  const [activeTab, setActiveTab] = useState('all')

  const brewSessions = useBrewSessions()
  const fermSessions = useFermSessions()
  const tiltSessions = useTiltSessions()
  const iSpindelSessions = useiSpindelSessions()
  const stillSessions = useStillSessions()

  const devicesQuery = useQuery({
    queryKey: ['devices'],
    queryFn: () => fetchJSON('/api/devices'),
  })

  const isLoading = brewSessions.isLoading || fermSessions.isLoading || 
                   tiltSessions.isLoading || iSpindelSessions.isLoading || 
                   stillSessions.isLoading || devicesQuery.isLoading

  // Filter out failed queries
  const activeBrew = brewSessions.data || []
  const activeFerm = fermSessions.data || []
  const activeTilt = tiltSessions.data || []
  const activeiSpindel = iSpindelSessions.data || []
  const activeStill = stillSessions.data || []
  const allDevices = devicesQuery.data || []

  // Helper to merge active sessions with configured inactive devices
  function getDisplaySessions(activeList, machineTypes) {
    const display = [...activeList]
    const activeUids = display.map(s => s.uid)
    const matchingDevices = allDevices.filter(d => machineTypes.includes(d.machine_type))
    
    matchingDevices.forEach(d => {
      if (!activeUids.includes(d.uid)) {
        display.push({
          uid: d.uid,
          alias: d.alias,
          machine_type: d.machine_type,
          active: false,
          graph: null
        })
      }
    })
    return display
  }

  const allBrew = activeBrew // PicoBrews handle their own sessions
  const allFerm = getDisplaySessions(activeFerm, ['PicoFerm'])
  const allTilt = getDisplaySessions(activeTilt, ['Tilt'])
  const alliSpindel = getDisplaySessions(activeiSpindel, ['iSpindel'])
  const allStill = getDisplaySessions(activeStill, ['PicoStill'])

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    )
  }

  const tabs = [
    { id: 'all', label: 'All', count: allBrew.length + allFerm.length + allTilt.length + alliSpindel.length + allStill.length },
    { id: 'brew', label: 'Brew', count: allBrew.length },
    { id: 'ferm', label: 'Ferm', count: allFerm.length },
    { id: 'tilt', label: 'Tilt', count: allTilt.length },
    { id: 'ispindel', label: 'iSpindel', count: alliSpindel.length },
    { id: 'still', label: 'Still', count: allStill.length },
  ]

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Dashboard</h1>
          <p className="text-zinc-500 text-sm mt-1">Monitor your brewing sessions</p>
        </div>
        <div className="flex items-center gap-2">
          <span className="flex h-3 w-3">
            <span className="animate-ping absolute inline-flex h-3 w-3 rounded-full bg-accent opacity-75"></span>
            <span className="relative inline-flex rounded-full h-3 w-3 bg-accent"></span>
          </span>
          <span className="text-sm text-zinc-500">Live</span>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-2 overflow-x-auto pb-2 scrollbar-hide">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            className={`
              px-4 py-2 rounded-lg text-sm font-medium whitespace-nowrap transition-colors
              ${activeTab === tab.id
                ? 'bg-primary text-black'
                : 'bg-surface text-zinc-400 hover:text-white'}
            `}
          >
            {tab.label}
            {tab.count > 0 && (
              <span className={`ml-2 px-1.5 py-0.5 rounded text-xs
                ${activeTab === tab.id ? 'bg-black/20' : 'bg-surface-alt'}`}>
                {tab.count}
              </span>
            )}
          </button>
        ))}
      </div>

      {/* Session Cards Grid */}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {/* Brew Sessions */}
        {(activeTab === 'all' || activeTab === 'brew') && allBrew.map((session) => (
          <SessionCard key={session.uid} session={session} type="brew">
            <LiveGraph data={session.graph} type="brew" />
          </SessionCard>
        ))}

        {/* Ferm Sessions */}
        {(activeTab === 'all' || activeTab === 'ferm') && allFerm.map((session) => (
          <SessionCard key={session.uid} session={session} type="ferm">
            <LiveGraph data={session.graph} type="ferm" />
          </SessionCard>
        ))}

        {/* Tilt Sessions */}
        {(activeTab === 'all' || activeTab === 'tilt') && allTilt.map((session) => (
          <SessionCard key={session.uid} session={session} type="tilt">
            <LiveGraph data={session.graph} type="tilt" />
          </SessionCard>
        ))}

        {/* iSpindel Sessions */}
        {(activeTab === 'all' || activeTab === 'ispindel') && alliSpindel.map((session) => (
          <SessionCard key={session.uid} session={session} type="ispindel">
            <LiveGraph data={session.graph} type="ispindel" />
          </SessionCard>
        ))}

        {/* Still Sessions */}
        {(activeTab === 'all' || activeTab === 'still') && allStill.map((session) => (
          <SessionCard key={session.uid} session={session} type="still">
            <LiveGraph data={session.graph} type="still" />
          </SessionCard>
        ))}
      </div>

      {/* Empty State */}
      {allBrew.length === 0 && allFerm.length === 0 && allTilt.length === 0 && 
       alliSpindel.length === 0 && allStill.length === 0 && (
        <div className="text-center py-12">
          <div className="w-16 h-16 mx-auto mb-4 rounded-full bg-surface flex items-center justify-center">
            <span className="text-3xl">🍺</span>
          </div>
          <h3 className="text-lg font-medium">No active sessions</h3>
          <p className="text-zinc-500 text-sm mt-1">Start a brew or fermentation to see it here</p>
        </div>
      )}
    </div>
  )
}