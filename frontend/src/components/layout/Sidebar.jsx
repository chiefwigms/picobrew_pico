import { Link, useLocation } from 'react-router-dom'
import {
  LayoutDashboard,
  Beer,
  History,
  Settings,
  Wine,
  HelpCircle,
  Info,
  X
} from 'lucide-react'

const navItems = [
  { path: '/', icon: LayoutDashboard, label: 'Dashboard' },
  { path: '/recipes', icon: Beer, label: 'Recipes' },
  { path: '/history', icon: History, label: 'History' },
  { path: '/devices', icon: Wine, label: 'Devices' },
  { path: '/support', icon: HelpCircle, label: 'Support' },
  { path: '/about', icon: Info, label: 'About' },
  { path: '/settings', icon: Settings, label: 'Settings' },
]

export default function Sidebar({ open, onClose }) {
  const location = useLocation()

  return (
    <>
      {/* Backdrop */}
      {open && (
        <div 
          className="fixed inset-0 bg-black/50 z-40 lg:hidden"
          onClick={onClose}
        />
      )}

      {/* Sidebar */}
      <aside className={`
        fixed top-0 left-0 z-50 h-full w-64 bg-surface border-r border-border
        transform transition-transform duration-300 ease-in-out
        lg:translate-x-0
        ${open ? 'translate-x-0' : '-translate-x-full'}
      `}>
        <div className="flex items-center justify-between p-4 border-b border-border">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-lg bg-primary flex items-center justify-center">
              <Beer className="w-6 h-6 text-black" />
            </div>
            <div>
              <h1 className="font-semibold text-lg">PicoBrew</h1>
              <p className="text-xs text-zinc-500">Server</p>
            </div>
          </div>
          <button 
            onClick={onClose}
            className="lg:hidden p-2 hover:bg-surface-alt rounded-lg"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="p-4 space-y-1">
          {navItems.map((item) => {
            const isActive = location.pathname === item.path || 
              (item.path !== '/' && location.pathname.startsWith(item.path))
            return (
              <Link
                key={item.path}
                to={item.path}
                onClick={onClose}
                className={`
                  flex items-center gap-3 px-4 py-3 rounded-lg transition-colors
                  ${isActive 
                    ? 'bg-primary/10 text-primary' 
                    : 'text-zinc-400 hover:bg-surface-alt hover:text-white'}
                `}
              >
                <item.icon className="w-5 h-5" />
                <span className="font-medium">{item.label}</span>
              </Link>
            )
          })}
        </nav>

        <div className="absolute bottom-0 left-0 right-0 p-4 border-t border-border">
          <div className="text-xs text-zinc-500">
            <p>PicoBrew Server v2.0</p>
            <p className="mt-1">Connected to brewpi</p>
          </div>
        </div>
      </aside>
    </>
  )
}