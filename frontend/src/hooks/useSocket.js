import { useEffect, useRef, useCallback } from 'react'
import { io } from 'socket.io-client'
import { useNotifications } from './useNotifications'

export function useSocket(onEvent) {
  const socketRef = useRef(null)
  const { addNotification } = useNotifications()
  const boundEvents = useRef(new Map())

  useEffect(() => {
    // Connect to SocketIO
    socketRef.current = io(window.location.host, {
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: 5,
      reconnectionDelay: 1000,
    })

    socketRef.current.on('connect', () => {
      console.log('Socket connected')
      addNotification({
        type: 'success',
        message: 'Connected to server',
      })
    })

    socketRef.current.on('disconnect', () => {
      console.log('Socket disconnected')
      addNotification({
        type: 'warning',
        message: 'Disconnected from server',
      })
    })

    socketRef.current.on('connect_error', () => {
      addNotification({
        type: 'error',
        message: 'Connection error',
      })
    })

    return () => {
      if (socketRef.current) {
        socketRef.current.disconnect()
      }
    }
  }, [])

  // The set of events changes as sessions come and go, so the handlers are
  // bound and rebound whenever the map changes rather than only on mount.
  useEffect(() => {
    const socket = socketRef.current
    if (!socket || !onEvent) return

    const wanted = new Map(Object.entries(onEvent))

    for (const [event, handler] of boundEvents.current) {
      if (wanted.get(event) !== handler) {
        socket.off(event)
        boundEvents.current.delete(event)
      }
    }
    for (const [event, handler] of wanted) {
      if (boundEvents.current.get(event) !== handler) {
        socket.on(event, handler)
        boundEvents.current.set(event, handler)
      }
    }
  }, [onEvent])

  const emit = useCallback((event, data) => {
    if (socketRef.current?.connected) {
      socketRef.current.emit(event, data)
    }
  }, [])

  return { socket: socketRef.current, emit }
}