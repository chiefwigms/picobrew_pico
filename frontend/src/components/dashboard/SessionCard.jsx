import { useState } from 'react'
import { ChevronDown, ChevronUp, Play, Square, Wifi, WifiOff } from 'lucide-react'
import Badge from '../common/Badge'
import Button from '../common/Button'
import { useSessions } from '../../hooks/useSessions'

const typeConfig = {
  brew: { label: 'Brew', color: 'primary' },
  ferm: { label: 'Ferm', color: 'secondary' },
  tilt: { label: 'Tilt', color: 'success' },
  ispindel: { label: 'iSpindel', color: 'warning' },
  still: { label: 'Still', color: 'default' },
}

export default function SessionCard({ session, type, children }) {
  const [expanded, setExpanded] = useState(session.active)
  const { startSession, stopSession, isStarting, isStopping } = useSessions(session.uid, type)
  const config = typeConfig[type]

  const handleToggle = () => {
    if (session.active) {
      stopSession(type, session.uid)
    } else {
      startSession(type, session.uid)
    }
  }

  const isOnline = session.active

  return (
    <div className="bg-surface border border-border rounded-xl overflow-hidden">
      {/* Header */}
      <button
        onClick={() => setExpanded(!expanded)}
        className="w-full px-4 py-3 flex items-center justify-between hover:bg-surface-alt/50 transition-colors"
      >
        <div className="flex items-center gap-3">
          <div className={`
            w-2 h-2 rounded-full
            ${isOnline ? 'bg-accent animate-pulse-glow' : 'bg-zinc-600'}
          `} />
          <div className="text-left">
            <div className="flex items-center gap-2">
              <span className="font-medium">
                {session.alias || session.uid?.slice(0, 8) || 'Unknown'}
              </span>
              <Badge variant={config.color}>{config.label}</Badge>
            </div>
            <div className="text-xs text-zinc-500 flex items-center gap-2 mt-0.5">
              {isOnline ? (
                <>
                  <Wifi className="w-3 h-3" />
                  <span>Active</span>
                </>
              ) : (
                <>
                  <WifiOff className="w-3 h-3" />
                  <span>Inactive</span>
                </>
              )}
              {session.date && (
                <span>• {new Date(session.date).toLocaleDateString()}</span>
              )}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {expanded ? <ChevronUp className="w-5 h-5" /> : <ChevronDown className="w-5 h-5" />}
        </div>
      </button>

      {/* Expanded Content */}
      {expanded && (
        <div className="border-t border-border">
          {/* Actions - brew sessions are driven by the device, not the server */}
          {type !== 'brew' && (
            <div className="px-4 py-2 flex gap-2 border-b border-border">
              <Button
                variant={session.active ? 'danger' : 'primary'}
                size="sm"
                onClick={handleToggle}
                loading={isStarting || isStopping}
                className="flex-1"
              >
                {session.active ? (
                  <>
                    <Square className="w-4 h-4" />
                    Stop
                  </>
                ) : (
                  <>
                    <Play className="w-4 h-4" />
                    Start
                  </>
                )}
              </Button>
            </div>
          )}

          {/* Graph */}
          <div className="p-4">
            {children}
          </div>

          {/* Metadata */}
          <div className="px-4 py-3 bg-surface-alt/30 border-t border-border">
            <div className="grid grid-cols-2 gap-4 text-sm">
              {session.machine_type && (
                <div>
                  <span className="text-zinc-500">Machine</span>
                  <p className="font-medium mt-0.5">{session.machine_type}</p>
                </div>
              )}
              {session.uid && (
                <div>
                  <span className="text-zinc-500">UID</span>
                  <p className="font-mono text-xs mt-0.5">{session.uid}</p>
                </div>
              )}
              {session.date && (
                <div>
                  <span className="text-zinc-500">Started</span>
                  <p className="text-xs mt-0.5">{new Date(session.date).toLocaleString()}</p>
                </div>
              )}
              {session.end_date && (
                <div>
                  <span className="text-zinc-500">Ended</span>
                  <p className="text-xs mt-0.5">{new Date(session.end_date).toLocaleString()}</p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}