import { useMemo } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useSocket } from './useSocket'

const API_BASE = ''

// Session types as the server names them (app/main/config.py: SessionType).
// The server emits live updates as '<event>|<uid>', one event per session.
const SESSION_TYPES = {
  brew: { name: 'brew', event: 'brew_session_update' },
  ferm: { name: 'ferm', event: 'ferm_session_update' },
  tilt: { name: 'tilt', event: 'tilt_session_update' },
  ispindel: { name: 'iSpindel', event: 'iSpindel_session_update' },
  still: { name: 'still', event: 'still_session_update' },
}

async function fetchJSON(url, options = {}) {
  const res = await fetch(`${API_BASE}${url}`, {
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

export function useSessions(uid = null, type = null) {
  const queryClient = useQueryClient()

  const session = SESSION_TYPES[type] || null

  // The server emits one event per session: '<event>|<uid>'.
  const onEvent = useMemo(() => {
    if (!session || !uid) return {}
    const queryKey = ['sessions', session.name]
    return {
      [`${session.event}|${uid}`]: () => {
        queryClient.invalidateQueries(queryKey)
      },
    }
  }, [session, uid, queryClient])

  const { emit } = useSocket(onEvent)

  const startMutation = useMutation({
    mutationFn: ({ type, uid }) => fetchJSON(`/device/${uid}/sessions/${SESSION_TYPES[type].name}`, {
      method: 'PUT',
      body: JSON.stringify({ active: true }),
    }),
    onSuccess: () => {
      queryClient.invalidateQueries(['sessions'])
    },
  })

  const stopMutation = useMutation({
    mutationFn: ({ type, uid }) => fetchJSON(`/device/${uid}/sessions/${SESSION_TYPES[type].name}`, {
      method: 'PUT',
      body: JSON.stringify({ active: false }),
    }),
    onSuccess: () => {
      queryClient.invalidateQueries(['sessions'])
    },
  })

  return {
    startSession: (type, uid) => startMutation.mutate({ type, uid }),
    stopSession: (type, uid) => stopMutation.mutate({ type, uid }),
    isStarting: startMutation.isPending,
    isStopping: stopMutation.isPending,
  }
}

export function useBrewSessions() {
  return useQuery({
    queryKey: ['sessions', 'brew'],
    queryFn: () => fetchJSON('/api/sessions/active/brew'),
    staleTime: 5000,
  })
}

export function useFermSessions() {
  return useQuery({
    queryKey: ['sessions', 'ferm'],
    queryFn: () => fetchJSON('/api/sessions/active/ferm'),
    staleTime: 5000,
  })
}

export function useTiltSessions() {
  return useQuery({
    queryKey: ['sessions', 'tilt'],
    queryFn: () => fetchJSON('/api/sessions/active/tilt'),
    staleTime: 5000,
  })
}

export function useiSpindelSessions() {
  return useQuery({
    queryKey: ['sessions', 'ispindel'],
    queryFn: () => fetchJSON('/api/sessions/active/ispindel'),
    staleTime: 5000,
  })
}

export function useStillSessions() {
  return useQuery({
    queryKey: ['sessions', 'still'],
    queryFn: () => fetchJSON('/api/sessions/active/still'),
    staleTime: 5000,
  })
}