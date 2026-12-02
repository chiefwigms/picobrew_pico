import { useState, useRef, useEffect } from 'react'
import { Link } from 'react-router-dom'
import { Bell, Menu, Search, X, Check, Trash2, Beer } from 'lucide-react'
import { useNotifications } from '../../hooks/useNotifications'

export default function TopBar({ onMenuClick }) {
  const [searchOpen, setSearchOpen] = useState(false)
  const [notifOpen, setNotifOpen] = useState(false)
  const notifRef = useRef(null)
  const { notifications, markAsRead, clearAll } = useNotifications()
  const unreadCount = notifications.filter(n => !n.read).length

  useEffect(() => {
    function handleClickOutside(e) {
      if (notifRef.current && !notifRef.current.contains(e.target)) {
        setNotifOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  return (
    <header className="sticky top-0 z-30 bg-surface/95 backdrop-blur-sm border-b border-border">
      <div className="flex items-center justify-between px-4 py-3">
        {/* Mobile menu button */}
        <button
          onClick={onMenuClick}
          className="lg:hidden p-2 hover:bg-surface-alt rounded-lg"
        >
          <Menu className="w-5 h-5" />
        </button>

        {/* Logo - desktop */}
        <Link to="/" className="hidden lg:flex items-center gap-2">
          <div className="w-8 h-8 rounded-lg bg-primary flex items-center justify-center">
            <Beer className="w-5 h-5 text-black" />
          </div>
          <span className="font-semibold">PicoBrew</span>
        </Link>

        {/* Search */}
        <div className="flex-1 max-w-md mx-4">
          {searchOpen ? (
            <div className="relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-zinc-500" />
              <input
                type="text"
                placeholder="Search recipes, sessions..."
                className="w-full pl-10 pr-10 py-2 bg-surface-alt border border-border rounded-lg
                  text-sm focus:outline-none focus:border-primary"
                autoFocus
              />
              <button
                onClick={() => setSearchOpen(false)}
                className="absolute right-3 top-1/2 -translate-y-1/2"
              >
                <X className="w-4 h-4 text-zinc-500" />
              </button>
            </div>
          ) : (
            <button
              onClick={() => setSearchOpen(true)}
              className="hidden sm:flex items-center gap-2 w-full max-w-md px-4 py-2 bg-surface-alt
                border border-border rounded-lg text-sm text-zinc-500 hover:border-zinc-600"
            >
              <Search className="w-4 h-4" />
              <span>Search...</span>
              <span className="ml-auto text-xs text-zinc-600">Ctrl+K</span>
            </button>
          )}
        </div>

        {/* Actions */}
        <div className="flex items-center gap-2">
          {/* Mobile search button */}
          <button
            onClick={() => setSearchOpen(true)}
            className="sm:hidden p-2 hover:bg-surface-alt rounded-lg"
          >
            <Search className="w-5 h-5" />
          </button>

          {/* Notifications */}
          <div className="relative" ref={notifRef}>
            <button
              onClick={() => setNotifOpen(!notifOpen)}
              className="relative p-2 hover:bg-surface-alt rounded-lg"
            >
              <Bell className="w-5 h-5" />
              {unreadCount > 0 && (
                <span className="absolute -top-1 -right-1 w-5 h-5 bg-warning text-white text-xs
                  rounded-full flex items-center justify-center">
                  {unreadCount > 9 ? '9+' : unreadCount}
                </span>
              )}
            </button>

            {notifOpen && (
              <div className="absolute right-0 mt-2 w-80 bg-surface border border-border rounded-lg shadow-lg overflow-hidden">
                <div className="flex items-center justify-between px-4 py-2 border-b border-border">
                  <span className="font-medium text-sm">Notifications</span>
                  {notifications.length > 0 && (
                    <button
                      onClick={clearAll}
                      className="text-xs text-zinc-500 hover:text-warning flex items-center gap-1"
                    >
                      <Trash2 className="w-3 h-3" /> Clear
                    </button>
                  )}
                </div>
                <div className="max-h-64 overflow-y-auto">
                  {notifications.length === 0 ? (
                    <div className="px-4 py-6 text-center text-zinc-500 text-sm">
                      No notifications
                    </div>
                  ) : (
                    notifications.map(n => (
                      <div
                        key={n.id}
                        onClick={() => markAsRead(n.id)}
                        className={`px-4 py-3 border-b border-border last:border-0 cursor-pointer hover:bg-surface-alt ${!n.read ? 'bg-surface-alt/50' : ''}`}
                      >
                        <div className="flex items-start gap-2">
                          {!n.read && <Check className="w-3 h-3 text-primary mt-1 flex-shrink-0" />}
                          <div className="flex-1 min-w-0">
                            <p className="text-sm font-medium">{n.title}</p>
                            {n.message && <p className="text-xs text-zinc-500 mt-0.5">{n.message}</p>}
                          </div>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </header>
  )
}