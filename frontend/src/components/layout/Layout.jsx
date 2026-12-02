import { useState, useEffect } from 'react'
import Sidebar from './Sidebar'
import BottomNav from './BottomNav'
import TopBar from './TopBar'
import Toast from '../common/Toast'
import { useNotifications } from '../../hooks/useNotifications'
import { ThemeProvider } from '../../context/ThemeContext'

export default function Layout({ children }) {
  const [sidebarOpen, setSidebarOpen] = useState(false)
  const { notifications, removeNotification } = useNotifications()

  return (
    <ThemeProvider>
      <div className="min-h-screen bg-background text-foreground">
        {/* Desktop Sidebar */}
        <Sidebar open={sidebarOpen} onClose={() => setSidebarOpen(false)} />

        {/* Main Content */}
        <div className="lg:pl-64 pb-20 lg:pb-0">
          <TopBar onMenuClick={() => setSidebarOpen(true)} />

          <main className="p-4 md:p-6">
            {children}
          </main>
        </div>

        {/* Mobile Bottom Nav */}
        <BottomNav />

        {/* Toast Notifications */}
        <div className="fixed top-20 right-4 z-50 space-y-2">
          {notifications.map((notification) => (
            <Toast
              key={notification.id}
              {...notification}
              onClose={() => removeNotification(notification.id)}
            />
          ))}
        </div>
      </div>
    </ThemeProvider>
  )
}