'use client'

import { useCallback, useEffect, useRef, useState, type RefObject } from 'react'
import { TURNSTILE_SCRIPT_SRC, TURNSTILE_SITE_KEY } from '@/lib/turnstile-config'

/**
 * One place that renders the Cloudflare Turnstile widget.
 *
 * The api.js script is loaded once, in app/layout.tsx, with `render=explicit`.
 * That matters: without it, api.js also scans the page for `.cf-turnstile`
 * elements and renders them itself ("implicit" mode), which fought with the
 * explicit render() calls below and left the widget spinning forever.
 *
 * Status:
 *  - 'loading'     script not ready yet, or widget waiting on Cloudflare
 *  - 'solved'      a token is available (getToken())
 *  - 'unavailable' script never loaded, widget errored, or it hung; callers
 *                  stop hard-gating on the CAPTCHA so nobody is locked out
 */

export type TurnstileStatus = 'loading' | 'solved' | 'unavailable'

interface TurnstileApi {
  render: (container: string | HTMLElement, options: Record<string, unknown>) => string
  reset: (widgetId?: string) => void
  remove: (widgetId?: string) => void
  getResponse: (widgetId?: string) => string | undefined
}

declare global {
  interface Window {
    turnstile?: TurnstileApi
  }
}


const SCRIPT_WAIT_MS = 10_000
// If the widget renders but never produces a token or an error (the "keeps
// loading" state), stop blocking the form after this long.
const WIDGET_HANG_MS = 25_000

function ensureScript() {
  if (typeof document === 'undefined' || window.turnstile) return
  if (document.querySelector('script[src*="challenges.cloudflare.com/turnstile/v0/api.js"]')) return
  const s = document.createElement('script')
  s.src = TURNSTILE_SCRIPT_SRC
  s.async = true
  s.defer = true
  document.head.appendChild(s)
}

interface Options {
  theme?: 'light' | 'dark' | 'auto'
  language?: 'en' | 'ar'
  onToken?: (token: string) => void
  onReset?: () => void
}

export function useTurnstile(containerRef: RefObject<HTMLDivElement | null>, opts: Options = {}) {
  const [status, setStatus] = useState<TurnstileStatus>(TURNSTILE_SITE_KEY ? 'loading' : 'unavailable')
  const widgetIdRef = useRef<string | null>(null)
  const optsRef = useRef(opts)
  optsRef.current = opts

  useEffect(() => {
    if (!TURNSTILE_SITE_KEY) return
    let cancelled = false
    let hangTimer: ReturnType<typeof setTimeout> | undefined
    let pollTimer: ReturnType<typeof setInterval> | undefined

    const armHangTimer = () => {
      clearTimeout(hangTimer)
      hangTimer = setTimeout(() => {
        if (!cancelled) setStatus((s) => (s === 'solved' ? s : 'unavailable'))
      }, WIDGET_HANG_MS)
    }

    const tryRender = (): boolean => {
      const el = containerRef.current
      const ts = window.turnstile
      if (cancelled || !el || !ts) return false
      if (widgetIdRef.current) return true
      try {
        const theme = optsRef.current.theme
          ?? (document.documentElement.classList.contains('dark') ? 'dark' : 'light')
        widgetIdRef.current = ts.render(el, {
          sitekey: TURNSTILE_SITE_KEY,
          theme,
          ...(optsRef.current.language ? { language: optsRef.current.language } : {}),
          'refresh-expired': 'auto',
          callback: (token: string) => {
            clearTimeout(hangTimer)
            setStatus('solved')
            optsRef.current.onToken?.(token)
          },
          'error-callback': () => {
            clearTimeout(hangTimer)
            setStatus('unavailable')
            optsRef.current.onReset?.()
            // Returning true tells Turnstile we handled the error (no console throw).
            return true
          },
          'expired-callback': () => {
            setStatus('loading')
            optsRef.current.onReset?.()
            armHangTimer()
          },
          'timeout-callback': () => {
            setStatus('unavailable')
            optsRef.current.onReset?.()
          },
          'unsupported-callback': () => {
            setStatus('unavailable')
          },
        })
        armHangTimer()
        return true
      } catch (err) {
        console.error('[turnstile] render failed', err)
        setStatus('unavailable')
        return true // don't keep retrying a render that throws
      }
    }

    ensureScript()
    if (!tryRender()) {
      const started = Date.now()
      pollTimer = setInterval(() => {
        if (cancelled || tryRender()) { clearInterval(pollTimer); return }
        if (Date.now() - started > SCRIPT_WAIT_MS) {
          clearInterval(pollTimer)
          setStatus('unavailable')
        }
      }, 250)
    }

    return () => {
      cancelled = true
      clearInterval(pollTimer)
      clearTimeout(hangTimer)
      const id = widgetIdRef.current
      widgetIdRef.current = null
      if (id && window.turnstile) {
        try { window.turnstile.remove(id) } catch {}
      }
    }
  }, [containerRef])

  const getToken = useCallback((): string | undefined => {
    const id = widgetIdRef.current
    if (!id || !window.turnstile) return undefined
    try { return window.turnstile.getResponse(id) || undefined } catch { return undefined }
  }, [])

  // A token can only be redeemed once; call after every use so the next
  // submit gets a fresh one.
  const reset = useCallback(() => {
    const id = widgetIdRef.current
    if (!id || !window.turnstile) return
    try { window.turnstile.reset(id) } catch {}
  }, [])

  return { enabled: !!TURNSTILE_SITE_KEY, status, getToken, reset }
}
