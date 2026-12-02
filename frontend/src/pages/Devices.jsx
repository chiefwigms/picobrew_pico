import { useState, useEffect } from 'react'
import { Monitor, Plus, Settings, RefreshCw, Wifi, WifiOff, X, Trash2 } from 'lucide-react'
import Card, { CardBody, CardHeader } from '../components/common/Card'
import Button from '../components/common/Button'
import Badge from '../components/common/Badge'

const API = ''

async function fetchJSON(url, options = {}) {
  const res = await fetch(`${API}${url}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...options.headers,
    },
  })
  if (!res.ok) throw new Error(await res.text())
  if (res.status === 204) return null
  return res.json()
}

export default function Devices() {
  const [devices, setDevices] = useState([])
  const [showAddModal, setShowAddModal] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState(null)

  const machineTypes = [
    { id: 'PicoBrewC', label: 'PicoBrew C' },
    { id: 'PicoBrew', label: 'Picobrew Pro/S' },
    { id: 'Zymatic', label: 'Zymatic' },
    { id: 'ZSeries', label: 'ZSeries' },
    { id: 'PicoFerm', label: 'PicoFerm' },
    { id: 'PicoStill', label: 'PicoStill' },
    { id: 'iSpindel', label: 'iSpindel' },
    { id: 'Tilt', label: 'Tilt' },
  ]

  useEffect(() => {
    loadDevices()
  }, [])

  async function loadDevices() {
    try {
      setLoading(true)
      const data = await fetchJSON('/api/devices')
      setDevices(data)
      setError(null)
    } catch (e) {
      setError(e.message)
    } finally {
      setLoading(false)
    }
  }

  async function handleDelete(uid, machineType) {
    if (!confirm('Are you sure you want to delete this device?')) return
    try {
      await fetchJSON(`/api/devices/${uid}`, {
        method: 'DELETE',
        body: JSON.stringify({ machine_type: machineType }),
      })
      loadDevices()
    } catch (e) {
      alert('Error: ' + e.message)
    }
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Devices</h1>
          <p className="text-zinc-500 text-sm mt-1">Manage your brewing equipment</p>
        </div>
        <Button variant="primary" onClick={() => setShowAddModal(true)}>
          <Plus className="w-4 h-4" />
          Add Device
        </Button>
      </div>

      {error && (
        <div className="bg-red-500/10 border border-red-500/50 rounded-lg p-4 text-red-500 text-sm">
          Error loading devices: {error}
        </div>
      )}

      {/* Device Grid */}
      {loading ? (
        <div className="text-center py-12 text-zinc-500">Loading...</div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {devices.map((device) => (
            <Card key={device.uid}>
              <CardHeader className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className={`
                    w-10 h-10 rounded-lg flex items-center justify-center
                    ${device.online ? 'bg-accent/10' : 'bg-surface-alt'}
                  `}>
                    <Monitor className={`w-5 h-5 ${device.online ? 'text-accent' : 'text-zinc-500'}`} />
                  </div>
                  <div>
                    <h3 className="font-medium">{device.alias || device.uid}</h3>
                    <p className="text-xs text-zinc-500">{device.machine_type}</p>
                  </div>
                </div>
                <Badge variant={device.online ? 'success' : 'default'}>
                  {device.online ? (
                    <>
                      <Wifi className="w-3 h-3 mr-1" />
                      Online
                    </>
                  ) : (
                    <>
                      <WifiOff className="w-3 h-3 mr-1" />
                      Offline
                    </>
                  )}
                </Badge>
              </CardHeader>

              <CardBody className="space-y-3">
                {/* Device Info */}
                <div className="grid grid-cols-2 gap-4 text-sm">
                  <div>
                    <span className="text-zinc-500">UID</span>
                    <p className="font-mono text-xs mt-0.5">{device.uid}</p>
                  </div>
                  {device.ip_address && (
                    <div>
                      <span className="text-zinc-500">IP</span>
                      <p className="font-mono text-xs mt-0.5">{device.ip_address}</p>
                    </div>
                  )}
                  {device.stats?.total_sessions !== undefined && (
                    <div>
                      <span className="text-zinc-500">Total Sessions</span>
                      <p className="text-xs mt-0.5">{device.stats.total_sessions}</p>
                    </div>
                  )}
                  {device.stats?.dirty_sessions_since_clean > 0 && (
                    <div>
                      <span className="text-zinc-500">Dirty Sessions</span>
                      <p className="text-xs mt-0.5">
                        <Badge variant={device.stats.dirty_sessions_since_clean >= 3 ? 'warning' : 'default'}>
                          {device.stats.dirty_sessions_since_clean}
                        </Badge>
                      </p>
                    </div>
                  )}
                </div>

                {/* Actions */}
                <div className="flex gap-2 pt-2 border-t border-border">
                  <Button
                    variant="danger"
                    size="sm"
                    className="flex-1"
                    onClick={() => handleDelete(device.uid, device.machine_type)}
                  >
                    <Trash2 className="w-4 h-4" />
                    Delete
                  </Button>
                </div>
              </CardBody>
            </Card>
          ))}
        </div>
      )}

      {/* Empty State */}
      {!loading && devices.length === 0 && (
        <div className="text-center py-12">
          <div className="w-16 h-16 mx-auto mb-4 rounded-full bg-surface flex items-center justify-center">
            <Monitor className="w-8 h-8 text-zinc-500" />
          </div>
          <h3 className="text-lg font-medium">No devices configured</h3>
          <p className="text-zinc-500 text-sm mt-1">Add a device to start monitoring</p>
          <Button variant="primary" className="mt-4" onClick={() => setShowAddModal(true)}>
            <Plus className="w-4 h-4" />
            Add Device
          </Button>
        </div>
      )}

      {/* Add Device Modal */}
      {showAddModal && (
        <AddDeviceModal
          onClose={() => setShowAddModal(false)}
          onSuccess={() => {
            setShowAddModal(false)
            loadDevices()
          }}
          machineTypes={machineTypes}
        />
      )}
    </div>
  )
}

function AddDeviceModal({ onClose, onSuccess, machineTypes }) {
  const [formData, setFormData] = useState({
    machine_type: 'PicoBrewC',
    uid: '',
    alias: '',
    ip_addr: '',
    alt_firmware: false,
  })
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState(null)

  function handleChange(e) {
    const { name, value, type, checked } = e.target
    setFormData(prev => ({
      ...prev,
      [name]: type === 'checkbox' ? checked : value
    }))
  }

  async function handleSubmit(e) {
    e.preventDefault()
    setSaving(true)
    setError(null)

    try {
      await fetchJSON('/api/devices', {
        method: 'POST',
        body: JSON.stringify(formData),
      })
      onSuccess()
    } catch (e) {
      setError(e.message)
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50">
      <div className="bg-surface border border-border rounded-lg w-full max-w-md p-6">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-semibold">Add New Device</h2>
          <button onClick={onClose} className="p-2 hover:bg-surface-alt rounded-lg">
            <X className="w-5 h-5" />
          </button>
        </div>

        {error && (
          <div className="bg-red-500/10 border border-red-500/50 rounded-lg p-3 text-red-500 text-sm mb-4">
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-sm font-medium mb-1">Machine Type</label>
            <select
              name="machine_type"
              value={formData.machine_type}
              onChange={handleChange}
              className="w-full px-3 py-2 bg-surface-alt border border-border rounded-lg text-sm"
            >
              {machineTypes.map(type => (
                <option key={type.id} value={type.id}>{type.label}</option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium mb-1">Machine/Product ID</label>
            <input
              type="text"
              name="uid"
              value={formData.uid}
              onChange={handleChange}
              placeholder="Product ID (Username > Settings > Equipment)"
              className="w-full px-3 py-2 bg-surface-alt border border-border rounded-lg text-sm"
              required
            />
          </div>

          <div>
            <label className="block text-sm font-medium mb-1">Alias</label>
            <input
              type="text"
              name="alias"
              value={formData.alias}
              onChange={handleChange}
              placeholder="BrewHaus Alias"
              className="w-full px-3 py-2 bg-surface-alt border border-border rounded-lg text-sm"
              required
            />
          </div>

          {formData.machine_type === 'PicoStill' && (
            <div>
              <label className="block text-sm font-medium mb-1">IP Address</label>
              <input
                type="text"
                name="ip_addr"
                value={formData.ip_addr}
                onChange={handleChange}
                placeholder="192.168.72.108"
                className="w-full px-3 py-2 bg-surface-alt border border-border rounded-lg text-sm"
              />
            </div>
          )}

          {formData.machine_type === 'PicoBrewC' && (
            <div className="flex items-center gap-2">
              <input
                type="checkbox"
                name="alt_firmware"
                checked={formData.alt_firmware}
                onChange={handleChange}
                className="w-4 h-4"
              />
              <label className="text-sm">Alternative Firmware</label>
            </div>
          )}

          <div className="flex gap-3 pt-2">
            <Button type="button" variant="ghost" onClick={onClose} className="flex-1">
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={saving} className="flex-1">
              {saving ? 'Saving...' : 'Save'}
            </Button>
          </div>
        </form>
      </div>
    </div>
  )
}
