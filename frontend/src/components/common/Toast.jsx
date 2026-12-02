import { CheckCircle, AlertCircle, AlertTriangle, Info, X } from 'lucide-react'

const icons = {
  success: CheckCircle,
  error: AlertCircle,
  warning: AlertTriangle,
  info: Info,
}

const colors = {
  success: 'bg-accent border-accent',
  error: 'bg-warning border-warning',
  warning: 'bg-primary border-primary',
  info: 'bg-secondary border-secondary',
}

export default function Toast({ type = 'info', message, onClose }) {
  const Icon = icons[type]
  const colorClass = colors[type]

  return (
    <div className={`
      flex items-center gap-3 px-4 py-3 rounded-lg border-l-4 bg-surface shadow-lg
      animate-slide-up ${colorClass}
    `}>
      <Icon className={`w-5 h-5 ${type === 'warning' ? 'text-black' : 'text-white'}`} />
      <p className="flex-1 text-sm">{message}</p>
      <button 
        onClick={onClose}
        className="p-1 hover:bg-white/10 rounded"
      >
        <X className="w-4 h-4" />
      </button>
    </div>
  )
}