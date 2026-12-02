import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { Moon, Bell, Wifi, Database, Server, RefreshCw, Download, AlertTriangle, Power, FileText, Thermometer, Radio, Save } from 'lucide-react'
import Card, { CardBody, CardHeader } from '../components/common/Card'
import Button from '../components/common/Button'
import Badge from '../components/common/Badge'
import { useTheme } from '../context/ThemeContext'

const API = ''
const UNITS_KEY = 'units'

async function fetchJSON(url, options = {}) {
  const res = await fetch(`${API}${url}`, {
    ...options,
    headers: { 'Content-Type': 'application/json', ...options.headers },
  })
  if (!res.ok) throw new Error(await res.text())
  return res.json()
}

export default function Settings() {
  const navigate = useNavigate()
  const { darkMode, setDarkMode } = useTheme()
  const [notifications, setNotifications] = useState(true)
  const [units, setUnits] = useState('imperial')
  const [systemInfo, setSystemInfo] = useState(null)
  const [loading, setLoading] = useState(true)
  const [platform, setPlatform] = useState(null)
  const [networkInfo, setNetworkInfo] = useState(null)

  useEffect(() => {
    loadSystemInfo()
    const savedUnits = localStorage.getItem(UNITS_KEY) || 'imperial'
    setUnits(savedUnits)
  }, [])

  function handleUnitsChange(newUnits) {
    setUnits(newUnits)
    localStorage.setItem(UNITS_KEY, newUnits)
  }

  async function loadSystemInfo() {
    try {
      const data = await fetchJSON('/api/system/about')
      setSystemInfo(data)
      if (data.server_info?.hostname) {
        setPlatform('RaspberryPi')
        try {
          const netData = await fetchJSON('/api/system/setup')
          setNetworkInfo(netData)
        } catch (e) {
          console.error('Failed to load network info:', e)
        }
      }
    } catch (e) {
      console.error('Failed to load system info:', e)
    } finally {
      setLoading(false)
    }
  }

  async function handleRestartServer() {
    if (confirm('Restart the server application?')) {
      try {
        await fetchJSON('/api/system/restart_server', { method: 'POST' })
        alert('Server restart initiated')
      } catch (e) {
        alert('Error: ' + (e.message || 'Unknown error'))
      }
    }
  }

  async function handleRestartSystem() {
    if (confirm('Restart the entire system? This will reboot the device.')) {
      try {
        await fetchJSON('/api/system/restart', { method: 'POST' })
        alert('System restart initiated. Please wait a few minutes before reloading.')
      } catch (e) {
        alert('Error: ' + (e.message || 'Unknown error'))
      }
    }
  }

  async function handleShutdownSystem() {
    if (confirm('Shutdown the system? This will power off the device.')) {
      try {
        await fetchJSON('/api/system/shutdown', { method: 'POST' })
        alert('System shutdown initiated. You may now safely unplug the device.')
      } catch (e) {
        alert('Error: ' + (e.message || 'Unknown error'))
      }
    }
  }

  return (
    <div className="space-y-6 max-w-2xl">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold">Settings</h1>
        <p className="text-muted text-sm mt-1">Configure your PicoBrew server</p>
      </div>

      {/* Appearance */}
      <Card>
        <CardHeader>
          <h2 className="font-semibold">Appearance</h2>
        </CardHeader>
        <CardBody className="space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <Moon className="w-5 h-5 text-muted" />
              <div>
                <p className="font-medium">Dark Mode</p>
                <p className="text-sm text-muted">Use dark theme</p>
              </div>
            </div>
            <button
              onClick={() => setDarkMode(!darkMode)}
              className={`w-12 h-6 rounded-full transition-colors relative ${darkMode ? 'bg-primary' : 'bg-surface-alt'}`}
            >
              <span className={`absolute top-1 w-4 h-4 rounded-full bg-white transition-transform ${darkMode ? 'left-7' : 'left-1'}`} />
            </button>
          </div>
        </CardBody>
      </Card>

      {/* Units */}
      <Card>
        <CardHeader>
          <h2 className="font-semibold">Units</h2>
        </CardHeader>
        <CardBody className="space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <Thermometer className="w-5 h-5 text-muted" />
              <div>
                <p className="font-medium">Temperature Unit</p>
                <p className="text-sm text-muted">Display temperatures in</p>
              </div>
            </div>
            <div className="flex gap-1">
              <button
                onClick={() => handleUnitsChange('imperial')}
                className={`px-3 py-1.5 rounded text-sm font-medium transition-colors ${
                  units === 'imperial' ? 'bg-primary text-white' : 'bg-surface-alt text-muted hover:text-foreground'
                }`}
              >
                °F Fahrenheit
              </button>
              <button
                onClick={() => handleUnitsChange('metric')}
                className={`px-3 py-1.5 rounded text-sm font-medium transition-colors ${
                  units === 'metric' ? 'bg-primary text-white' : 'bg-surface-alt text-muted hover:text-foreground'
                }`}
              >
                °C Celsius
              </button>
            </div>
          </div>
        </CardBody>
      </Card>

      {/* Notifications */}
      <Card>
        <CardHeader>
          <h2 className="font-semibold">Notifications</h2>
        </CardHeader>
        <CardBody className="space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <Bell className="w-5 h-5 text-muted" />
              <div>
                <p className="font-medium">Push Notifications</p>
                <p className="text-sm text-muted">Get notified about session events</p>
              </div>
            </div>
            <button
              onClick={() => setNotifications(!notifications)}
              className={`w-12 h-6 rounded-full transition-colors relative ${notifications ? 'bg-primary' : 'bg-surface-alt'}`}
            >
              <span className={`absolute top-1 w-4 h-4 rounded-full bg-white transition-transform ${notifications ? 'left-7' : 'left-1'}`} />
            </button>
          </div>
        </CardBody>
      </Card>

      {/* System Info */}
      <Card>
        <CardHeader>
          <h2 className="font-semibold">System</h2>
        </CardHeader>
        <CardBody className="space-y-4">
          <div className="flex items-center justify-between text-sm">
            <div className="flex items-center gap-3">
              <Server className="w-5 h-5 text-muted" />
              <span>Version</span>
            </div>
            <span className="text-muted">{loading ? '...' : systemInfo?.git_version || 'Unknown'}</span>
          </div>
          {systemInfo?.server_info?.os_version && (
            <div className="flex items-center justify-between text-sm">
              <div className="flex items-center gap-3">
                <Database className="w-5 h-5 text-muted" />
                <span>OS Version</span>
              </div>
              <span className="text-muted">{systemInfo.server_info.os_version}</span>
            </div>
          )}
          {systemInfo?.server_info?.hostname && (
            <div className="flex items-center justify-between text-sm">
              <div className="flex items-center gap-3">
                <Wifi className="w-5 h-5 text-muted" />
                <span>Hostname</span>
              </div>
              <span className="text-muted">{systemInfo.server_info.hostname}</span>
            </div>
          )}
          {systemInfo?.server_info?.ip_addresses && (
            <div className="flex items-center justify-between text-sm">
              <div className="flex items-center gap-3">
                <Wifi className="w-5 h-5 text-muted" />
                <span>IP Address</span>
              </div>
              <span className="text-muted">{systemInfo.server_info.ip_addresses.join(', ')}</span>
            </div>
          )}
          {systemInfo?.git_version !== systemInfo?.latest_git_sha && !loading && (
            <div className="flex items-center justify-between text-sm">
              <div className="flex items-center gap-3">
                <AlertTriangle className="w-5 h-5 text-warning" />
                <span>Update Available</span>
              </div>
              <Button variant="warning" size="sm" onClick={handleRestartServer}>
                <RefreshCw className="w-4 h-4" />
                Update/Restart
              </Button>
            </div>
          )}
        </CardBody>
      </Card>

      {/* Configuration */}
      <Card>
        <CardHeader>
          <h2 className="font-semibold">Configuration</h2>
        </CardHeader>
        <CardBody className="space-y-3">
          <Button variant="secondary" className="w-full justify-start" onClick={() => navigate('/support')}>
            <FileText className="w-4 h-4" />
            Support & Documentation
          </Button>
        </CardBody>
      </Card>

      {networkInfo && <NetworkSetup networkInfo={networkInfo} reloadData={loadSystemInfo} />}

      {/* System Logs */}
      <Card>
        <CardHeader>
          <h2 className="font-semibold">System Logs</h2>
        </CardHeader>
        <CardBody className="space-y-3">
          {platform === 'RaspberryPi' ? (
            <div className="flex gap-2">
              <Button variant="secondary" onClick={() => window.open('/api/system/logs/picobrew_pico', '_blank')}>
                <Download className="w-4 h-4" />
                Flask Logs
              </Button>
              <Button variant="secondary" onClick={() => window.open('/api/system/logs/nginx.access', '_blank')}>
                <Download className="w-4 h-4" />
                Nginx Access
              </Button>
              <Button variant="secondary" onClick={() => window.open('/api/system/logs/nginx.error', '_blank')}>
                <Download className="w-4 h-4" />
                Nginx Error
              </Button>
            </div>
          ) : (
            <p className="text-sm text-muted">Logs only available on Raspberry Pi</p>
          )}
        </CardBody>
      </Card>

      {/* System Actions */}
      {platform === 'RaspberryPi' && (
        <Card>
          <CardHeader>
            <h2 className="font-semibold">System Actions</h2>
          </CardHeader>
          <CardBody>
            <div className="flex gap-3">
              <Button variant="danger" onClick={handleRestartSystem}>
                <RefreshCw className="w-4 h-4" />
                Restart System
              </Button>
              <Button variant="danger" onClick={handleShutdownSystem}>
                <Power className="w-4 h-4" />
                Shutdown System
              </Button>
            </div>
          </CardBody>
        </Card>
      )}
    </div>
  )
}

function NetworkSetup({ networkInfo, reloadData }) {
  const [hostname, setHostname] = useState(networkInfo.hostname || '')
  const [wlanSsid, setWlanSsid] = useState(networkInfo.wireless_credentials?.ssid || '')
  const [wlanPassword, setWlanPassword] = useState('')
  const [showWlanPwd, setShowWlanPwd] = useState(false)
  const [apSsid, setApSsid] = useState(networkInfo.ap0?.ssid || '')
  const [apPassword, setApPassword] = useState(networkInfo.ap0?.passphrase || '')
  const [showApPwd, setShowApPwd] = useState(false)

  async function handleUpdate(payload) {
    try {
      await fetchJSON('/api/system/setup', {
        method: 'POST',
        body: JSON.stringify(payload)
      })
      alert('Settings updated successfully.')
      reloadData()
    } catch (e) {
      alert('Error: ' + e.message)
    }
  }

  return (
    <>
      {/* Network Configuration */}
      <Card>
        <CardHeader>
          <h2 className="font-semibold">Network Setup (wlan0)</h2>
        </CardHeader>
        <CardBody className="space-y-4">
          <div>
            <label className="block text-sm font-medium mb-1">Available Networks</label>
            <select
              className="w-full bg-surface-alt border border-border rounded px-3 py-2 text-sm"
              onChange={(e) => setWlanSsid(e.target.value)}
              value={wlanSsid}
            >
              <option value="">-- Select a Network --</option>
              {networkInfo.available_networks?.map((n, i) => (
                <option key={i} value={n.ssid}>{n.ssid} (Sig: {n.signal})</option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">SSID</label>
            <input
              type="text"
              className="w-full bg-surface-alt border border-border rounded px-3 py-2 text-sm"
              value={wlanSsid}
              onChange={(e) => setWlanSsid(e.target.value)}
              placeholder="Network Name"
            />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Password</label>
            <div className="flex gap-2">
              <input
                type={showWlanPwd ? "text" : "password"}
                className="flex-1 bg-surface-alt border border-border rounded px-3 py-2 text-sm"
                value={wlanPassword}
                onChange={(e) => setWlanPassword(e.target.value)}
                placeholder="Leave blank to keep unchanged"
              />
              <Button variant="secondary" onClick={() => setShowWlanPwd(!showWlanPwd)}>Show</Button>
            </div>
          </div>
          <Button className="w-full" onClick={() => handleUpdate({ interface: 'wlan0', ssid: wlanSsid, password: wlanPassword })}>
            <Save className="w-4 h-4 mr-2" />
            Save Wireless Settings
          </Button>
        </CardBody>
      </Card>

      {/* Access Point Configuration */}
      <Card>
        <CardHeader>
          <h2 className="font-semibold">Access Point Setup (ap0)</h2>
        </CardHeader>
        <CardBody className="space-y-4">
          <div>
            <label className="block text-sm font-medium mb-1">AP SSID</label>
            <input
              type="text"
              className="w-full bg-surface-alt border border-border rounded px-3 py-2 text-sm"
              value={apSsid}
              onChange={(e) => setApSsid(e.target.value)}
            />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">AP Password</label>
            <div className="flex gap-2">
              <input
                type={showApPwd ? "text" : "password"}
                className="flex-1 bg-surface-alt border border-border rounded px-3 py-2 text-sm"
                value={apPassword}
                onChange={(e) => setApPassword(e.target.value)}
              />
              <Button variant="secondary" onClick={() => setShowApPwd(!showApPwd)}>Show</Button>
            </div>
          </div>
          <Button className="w-full" onClick={() => handleUpdate({ interface: 'ap0', ssid: apSsid, password: apPassword })}>
            <Save className="w-4 h-4 mr-2" />
            Save Access Point Settings
          </Button>
        </CardBody>
      </Card>

      {/* Hostname Configuration */}
      <Card>
        <CardHeader>
          <h2 className="font-semibold">Hostname</h2>
        </CardHeader>
        <CardBody className="space-y-4">
          <div className="bg-warning/20 text-warning p-3 rounded text-sm flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" />
            <p>Changing the hostname will instantly reboot the device. Ensure no sessions are actively recording data.</p>
          </div>
          <div>
            <label className="block text-sm font-medium mb-1">Server Hostname</label>
            <input
              type="text"
              className="w-full bg-surface-alt border border-border rounded px-3 py-2 text-sm"
              value={hostname}
              onChange={(e) => setHostname(e.target.value)}
            />
          </div>
          <Button variant="danger" className="w-full" onClick={() => handleUpdate({ hostname })}>
            <RefreshCw className="w-4 h-4 mr-2" />
            Update Hostname & Reboot
          </Button>
        </CardBody>
      </Card>
    </>
  )
}