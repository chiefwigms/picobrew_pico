import { useState, useEffect } from 'react'
import { Server, GitBranch, AlertTriangle, Check, Wifi } from 'lucide-react'
import Card, { CardBody, CardHeader } from '../components/common/Card'
import Badge from '../components/common/Badge'

const API = ''

async function fetchJSON(url, options = {}) {
  const res = await fetch(`${API}${url}`, {
    ...options,
    headers: { 'Content-Type': 'application/json', ...options.headers },
  })
  if (!res.ok) throw new Error(await res.text())
  return res.json()
}

export default function About() {
  const [info, setInfo] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    loadInfo()
  }, [])

  async function loadInfo() {
    try {
      const data = await fetchJSON('/api/system/about')
      setInfo(data)
    } catch (e) {
      console.error('Failed to load about info:', e)
    } finally {
      setLoading(false)
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin w-8 h-8 border-2 border-primary border-t-transparent rounded-full" />
      </div>
    )
  }

  const hasUpdate = info?.git_version !== info?.latest_git_sha

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 className="text-2xl font-bold">About</h1>
        <p className="text-zinc-500 text-sm mt-1">Server information and version details</p>
      </div>

      {/* Server Info */}
      <Card>
        <CardHeader>
          <h2 className="font-semibold flex items-center gap-2">
            <Server className="w-5 h-5" />
            Server Information
          </h2>
        </CardHeader>
        <CardBody className="space-y-4">
          {info?.server_info?.hostname && (
            <div className="flex items-center justify-between text-sm">
              <span className="text-zinc-500">Hostname</span>
              <span className="font-medium">{info.server_info.hostname}</span>
            </div>
          )}
          {info?.server_info?.ip_addresses && (
            <div className="flex items-center justify-between text-sm">
              <span className="text-zinc-500 flex items-center gap-2">
                <Wifi className="w-4 h-4" /> IP Addresses
              </span>
              <div className="text-right">
                {info.server_info.ip_addresses.map((ip, i) => (
                  <div key={i} className="font-mono text-xs">{ip}</div>
                ))}
              </div>
            </div>
          )}
        </CardBody>
      </Card>

      {/* Version Info */}
      <Card>
        <CardHeader>
          <h2 className="font-semibold flex items-center gap-2">
            <GitBranch className="w-5 h-5" />
            Version Information
          </h2>
        </CardHeader>
        <CardBody className="space-y-4">
          <div className="flex items-center justify-between text-sm">
            <span className="text-zinc-500">Local Version</span>
            <span className="font-mono">{info?.git_version || 'Unknown'}</span>
          </div>

          {hasUpdate ? (
            <div className="flex items-center justify-between text-sm">
              <span className="text-zinc-500">Latest Version</span>
              <span className="font-mono text-warning">{info?.latest_git_sha || 'Unknown'}</span>
            </div>
          ) : (
            <div className="flex items-center gap-2 text-success">
              <Check className="w-4 h-4" />
              <span>No update available</span>
            </div>
          )}

          {info?.local_changes && (
            <div className="mt-4 p-4 bg-red-500/10 border border-red-500/30 rounded-lg">
              <div className="flex items-start gap-2">
                <AlertTriangle className="w-5 h-5 text-red-500 flex-shrink-0 mt-0.5" />
                <div>
                  <p className="font-medium text-red-500">Files with Local Conflicting Changes</p>
                  <pre className="mt-2 text-xs font-mono whitespace-pre-wrap text-zinc-400">
                    {info.local_changes}
                  </pre>
                </div>
              </div>
            </div>
          )}
        </CardBody>
      </Card>

      {/* Raspberry Pi Info */}
      {info?.raspberrypi_image && (
        <Card>
          <CardHeader>
            <h2 className="font-semibold">RaspberryPi Image Version</h2>
          </CardHeader>
          <CardBody>
            <pre className="text-sm font-mono text-zinc-400 whitespace-pre-wrap">
              {info.raspberrypi_image}
            </pre>
          </CardBody>
        </Card>
      )}

      {/* OS Release Info */}
      {info?.os_release && (
        <Card>
          <CardHeader>
            <h2 className="font-semibold">OS Release Info</h2>
          </CardHeader>
          <CardBody>
            <pre className="text-sm font-mono text-zinc-400 whitespace-pre-wrap">
              {info.os_release}
            </pre>
            {info?.raspberrypi_info && (
              <div className="mt-4">
                <h3 className="text-sm font-medium mb-2">System Info</h3>
                <pre className="text-sm font-mono text-zinc-400 whitespace-pre-wrap">
                  {info.raspberrypi_info}
                </pre>
              </div>
            )}
          </CardBody>
        </Card>
      )}
    </div>
  )
}