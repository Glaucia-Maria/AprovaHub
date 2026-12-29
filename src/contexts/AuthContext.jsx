import { useCallback, useEffect, useMemo, useState } from 'react'
import { AuthContext } from './authContext' 
import { supabase } from '../services/supabase'

const SESSION_IDLE_TIMEOUT_MS = 6 * 60 * 60 * 1000
const SESSION_ACTIVITY_STORAGE_PREFIX = 'aprovahub:last-activity:'

export function AuthProvider({ children }) {
  const [session, setSession] = useState(null)
  const [isLoading, setIsLoading] = useState(true)
  const [errorMessage, setErrorMessage] = useState('')

  useEffect(() => {
    let isActive = true
    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (isActive) {
        setSession(nextSession)
        setIsLoading(false)
        setErrorMessage('')
      }
    })

    async function loadSession() {
      const { data, error } = await supabase.auth.getSession()
      if (!isActive) return

      if (error) {
        setErrorMessage(`Não foi possível verificar sua sessão: ${error.message}`)
      } else {
        setSession(data.session)
      }
      setIsLoading(false)
    }

    loadSession()

    return () => {
      isActive = false
      subscription.unsubscribe()
    }
  }, [])

  const signIn = useCallback(async (email, password) => {
    setErrorMessage('')
    const { data, error } = await supabase.auth.signInWithPassword({ email, password })
    if (error) {
      setErrorMessage(`Não foi possível entrar: ${error.message}`)
      return false
    }

    setSession(data.session)
    return true
  }, [])

  const signOut = useCallback(async () => {
    setErrorMessage('')
    const { error } = await supabase.auth.signOut()
    if (error) {
      setErrorMessage(`Não foi possível encerrar a sessão: ${error.message}`)
      return false
    }

    if (session?.user?.id) {
      localStorage.removeItem(`${SESSION_ACTIVITY_STORAGE_PREFIX}${session.user.id}`)
    }
    setSession(null)
    return true
  }, [session])

  useEffect(() => {
    const userId = session?.user?.id
    if (!userId) return

    const activityKey = `${SESSION_ACTIVITY_STORAGE_PREFIX}${userId}`
    const storedActivity = Number(localStorage.getItem(activityKey))
    let lastActivityAt = Number.isFinite(storedActivity) && storedActivity > 0
      ? storedActivity
      : Date.now()
    let lastPersistedActivityAt = lastActivityAt
    let timeoutId
    let signOutPending = false

    const expireSession = () => {
      if (signOutPending) return
      signOutPending = true
      void signOut().then((success) => {
        if (!success) {
          signOutPending = false
          timeoutId = window.setTimeout(expireIfIdle, 60_000)
        }
      })
    }

    const expireIfIdle = () => {
      const remainingTime = SESSION_IDLE_TIMEOUT_MS - (Date.now() - lastActivityAt)
      if (remainingTime <= 0) {
        expireSession()
      } else {
        timeoutId = window.setTimeout(expireIfIdle, remainingTime)
      }
    }

    const scheduleExpiration = () => {
      window.clearTimeout(timeoutId)
      timeoutId = window.setTimeout(
        expireIfIdle,
        Math.max(SESSION_IDLE_TIMEOUT_MS - (Date.now() - lastActivityAt), 0),
      )
    }

    if (Date.now() - lastActivityAt >= SESSION_IDLE_TIMEOUT_MS) {
      expireSession()
      return
    }

    if (storedActivity <= 0 || !Number.isFinite(storedActivity)) {
      localStorage.setItem(activityKey, String(lastActivityAt))
    }

    const recordActivity = () => {
      const now = Date.now()
      if (now - lastActivityAt >= SESSION_IDLE_TIMEOUT_MS) {
        expireSession()
        return
      }

      lastActivityAt = now
      if (now - lastPersistedActivityAt >= 1000) {
        localStorage.setItem(activityKey, String(now))
        lastPersistedActivityAt = now
      }
      scheduleExpiration()
    }

    const syncActivity = (event) => {
      if (event.key !== activityKey || !event.newValue) return

      const nextActivityAt = Number(event.newValue)
      if (!Number.isFinite(nextActivityAt) || nextActivityAt <= lastActivityAt) return

      lastActivityAt = nextActivityAt
      lastPersistedActivityAt = nextActivityAt
      scheduleExpiration()
    }

    const persistActivity = () => {
      localStorage.setItem(activityKey, String(lastActivityAt))
    }

    const activityEvents = ['pointerdown', 'pointermove', 'keydown', 'scroll', 'touchstart']
    activityEvents.forEach((eventName) => {
      window.addEventListener(eventName, recordActivity, true)
    })
    window.addEventListener('storage', syncActivity)
    window.addEventListener('pagehide', persistActivity)
    scheduleExpiration()

    return () => {
      window.clearTimeout(timeoutId)
      activityEvents.forEach((eventName) => {
        window.removeEventListener(eventName, recordActivity, true)
      })
      window.removeEventListener('storage', syncActivity)
      window.removeEventListener('pagehide', persistActivity)
    }
  }, [session?.user?.id, signOut])

  const clearError = useCallback(() => setErrorMessage(''), [])

  const value = useMemo(() => ({
    session,
    user: session?.user ?? null,
    isLoading,
    errorMessage,
    signIn,
    signOut,
    clearError,
  }), [session, isLoading, errorMessage, signIn, signOut, clearError])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
