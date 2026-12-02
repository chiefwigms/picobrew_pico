import { Link, useLocation } from 'react-router-dom'
import { 
  LayoutDashboard, 
  Beer, 
  History, 
  Settings,
  Menu 
} from 'lucide-react'

const navItems = [
  { path: '/', icon: LayoutDashboard, label: 'Dashboard' },
  { path: '/recipes', icon: Beer, label: 'Recipes' },
  { path: '/history', icon: History, label: 'History' },
  { path: '/devices', icon: Settings, label: 'Devices' },
]

export default function BottomNav() {
  const location = useLocation()

  return (
    <nav className="fixed bottom-0 left-0 right-0 bg-surface border-t border-border lg:hidden z-40">
      <div className="flex justify-around items-center py-2">
        {navItems.map((item) => {
          const isActive = location.pathname === item.path ||
            (item.path !== '/' && location.pathname.startsWith(item.path))
          return (
            <Link
              key={item.path}
              to={item.path}
              className={`
                flex flex-col items-center gap-1 px-3 py-2 rounded-lg transition-colors
                ${isActive
                  ? 'text-primary'
                  : 'text-zinc-500 hover:text-zinc-300'}
              `}
            >
              <item.icon className="w-5 h-5" />
              <span className="text-xs">{item.label}</span>
            </Link>
          )
        })}
      </div>
    </nav>
  )
}