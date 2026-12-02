const variants = {
  default: 'bg-surface-alt text-zinc-400',
  primary: 'bg-primary/10 text-primary',
  success: 'bg-accent/10 text-accent',
  warning: 'bg-warning/10 text-warning',
  danger: 'bg-warning/10 text-warning',
}

export default function Badge({ children, variant = 'default', className = '' }) {
  return (
    <span className={`
      inline-flex items-center px-2 py-0.5 rounded text-xs font-medium
      ${variants[variant]} ${className}
    `}>
      {children}
    </span>
  )
}