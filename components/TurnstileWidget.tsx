'use client'

import { useRef } from 'react'
import { useTurnstile } from '@/lib/use-turnstile'

interface TurnstileWidgetProps {
  onToken: (token: string) => void
  onError?: () => void
  onExpire?: () => void
  theme?: 'light' | 'dark' | 'auto'
  language?: 'en' | 'ar'
}

// Thin wrapper around useTurnstile for forms that keep the token in state.
// The api.js script is loaded once in app/layout.tsx (render=explicit); this
// component no longer injects a second copy, which Turnstile does not support.
export default function TurnstileWidget({ onToken, onError, onExpire, theme, language }: TurnstileWidgetProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const { enabled } = useTurnstile(containerRef, {
    theme,
    language,
    onToken,
    onReset: () => { onError?.(); onExpire?.() },
  })

  if (!enabled) return null
  return <div ref={containerRef} className="mt-3 min-h-[65px]" />
}
