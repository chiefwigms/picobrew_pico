import { useState, useEffect } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Clock, ChevronDown, ChevronUp, Loader2 } from 'lucide-react'
import { useInfiniteQuery } from '@tanstack/react-query'
import Card, { CardBody } from '../components/common/Card'
import Badge from '../components/common/Badge'
import Button from '../components/common/Button'

const API = ''

async function fetchJSON(url, options = {}) {
  const res = await fetch(`${API}${url}`, {
    ...options,
    headers: { 'Content-Type': 'application/json', ...options.headers },
  })
  if (!res.ok) throw new Error(await res.text())
  return res.json()
}

const sessionTypeMap = {
  brew: 'Brew',
  ferm: 'Fermentation',
  iSpindel: 'iSpindel',
  tilt: 'Tilt',
  still: 'Still',
}

export default function History() {
  const [searchParams, setSearchParams] = useSearchParams()
  const typeParam = searchParams.get('type') || 'brew'

  const [activeTab, setActiveTab] = useState(typeParam)

  useEffect(() => {
    setActiveTab(typeParam)
  }, [typeParam])

  function handleTabChange(type) {
    setActiveTab(type)
    setSearchParams({ type })
  }

  const tabs = [
    { id: 'brew', label: 'Brew' },
    { id: 'ferm', label: 'Fermentation' },
    { id: 'iSpindel', label: 'iSpindel' },
    { id: 'tilt', label: 'Tilt' },
    { id: 'still', label: 'Still' },
  ]

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Session History</h1>
          <p className="text-zinc-500 text-sm mt-1">Browse past brewing sessions</p>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-2 overflow-x-auto pb-2">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            onClick={() => handleTabChange(tab.id)}
            className={`
              px-4 py-2 rounded-lg text-sm font-medium whitespace-nowrap transition-colors
              ${activeTab === tab.id ? 'bg-primary text-black' : 'bg-surface text-zinc-400 hover:text-white'}
            `}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Sessions */}
      <SessionList type={activeTab} />
    </div>
  )
}

function SessionList({ type }) {
  const {
    data,
    fetchNextPage,
    hasNextPage,
    isFetchingNextPage,
    isLoading,
    isError,
    error,
  } = useInfiniteQuery({
    queryKey: ['history', type],
    queryFn: ({ pageParam = 0 }) =>
      fetchJSON(`/api/sessions/${type}?offset=${pageParam}&limit=10`),
    getNextPageParam: (lastPage, pages) =>
      lastPage.length === 10 ? pages.length * 10 : undefined,
    enabled: !!type,
  })

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-64">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    )
  }

  if (isError) {
    return (
      <div className="text-center py-12">
        <p className="text-red-500">Error loading sessions: {error.message}</p>
      </div>
    )
  }

  const allSessions = data?.pages.flat() || []

  if (allSessions.length === 0) {
    return (
      <div className="text-center py-12">
        <div className="w-16 h-16 mx-auto mb-4 rounded-full bg-surface flex items-center justify-center">
          <Clock className="w-8 h-8 text-zinc-500" />
        </div>
        <h3 className="text-lg font-medium">No sessions found</h3>
        <p className="text-zinc-500 text-sm mt-1">Sessions will appear here once recorded</p>
      </div>
    )
  }

  return (
    <div className="space-y-4">
      {allSessions.map((session, idx) => (
        <SessionCard key={`${session.uid}-${session.date}-${idx}`} session={session} type={type} />
      ))}

      {hasNextPage && (
        <div className="text-center">
          <Button
            variant="secondary"
            onClick={() => fetchNextPage()}
            disabled={isFetchingNextPage}
          >
            {isFetchingNextPage ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Loading...
              </>
            ) : (
              'Load More'
            )}
          </Button>
        </div>
      )}
    </div>
  )
}

function SessionCard({ session, type }) {
  const [expanded, setExpanded] = useState(false)

  const formatDate = (isoString) => {
    if (!isoString) return 'Unknown'
    const date = new Date(isoString)
    return date.toLocaleDateString('en-US', {
      weekday: 'short',
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    })
  }

  const getSessionBadge = (stype) => {
    const badges = {
      brew: { color: 'primary', label: 'Brew' },
      ferm: { color: 'secondary', label: 'Ferm' },
      iSpindel: { color: 'secondary', label: 'iSp' },
      tilt: { color: 'secondary', label: 'Tilt' },
      still: { color: 'secondary', label: 'Still' },
    }
    return badges[stype] || { color: 'default', label: stype }
  }

  const badge = getSessionBadge(type)

  return (
    <Card>
      <CardBody>
        <div
          className="flex items-center justify-between cursor-pointer"
          onClick={() => setExpanded(!expanded)}
        >
          <div className="flex items-center gap-3">
            <div className="flex items-center justify-center w-10 h-10 rounded-lg bg-surface-alt">
              <Clock className="w-5 h-5 text-zinc-500" />
            </div>
            <div>
              <h3 className="font-medium">{session.name || session.alias || session.uid}</h3>
              <p className="text-xs text-zinc-500">
                {session.alias && session.name ? `${session.alias} • ` : ''}
                {formatDate(session.date)}
                {session.end_date && ` - ${formatDate(session.end_date)}`}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <Badge variant={badge.color}>{badge.label}</Badge>
            {expanded ? (
              <ChevronUp className="w-5 h-5 text-zinc-500" />
            ) : (
              <ChevronDown className="w-5 h-5 text-zinc-500" />
            )}
          </div>
        </div>

        {expanded && session.graph && (
          <div className="mt-4 pt-4 border-t border-border">
            <div className="text-sm text-zinc-500 mb-2">Session Data Available</div>
            <div className="bg-surface-alt rounded p-4">
              <p className="text-xs text-zinc-500">Graph data: {session.graph.chart_id}</p>
            </div>
          </div>
        )}
      </CardBody>
    </Card>
  )
}