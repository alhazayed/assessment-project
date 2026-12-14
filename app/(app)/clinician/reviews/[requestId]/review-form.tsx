'use client'

import { useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Loader2 } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import type { Lang } from '@/lib/i18n'

export default function ReviewForm({ lang, requestId }: { lang: Lang; requestId: string }) {
  const supabase = useMemo(() => createClient(), [])
  const router = useRouter()
  const isAr = lang === 'ar'
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const length = note.trim().length
  const valid = length >= 20 && length <= 4000

  async function submit() {
    setBusy(true)
    setError('')
    const { error: err } = await supabase.rpc('complete_vwelfare_review', { p_request_id: requestId, p_note: note })
    if (err) {
      setError(isAr ? 'تعذّر حفظ المراجعة. حاول مرة أخرى.' : 'The review could not be saved. Please try again.')
      setBusy(false)
      return
    }
    router.push('/clinician/reviews')
    router.refresh()
  }

  return (
    <section className="card p-6">
      <label htmlFor="review-note" className="block text-[15px] font-bold mb-2" style={{ color: 'var(--text-primary)' }}>
        {isAr ? 'مراجعتك' : 'Your review'}
      </label>
      <p className="text-[12.5px] mb-3" style={{ color: 'var(--text-muted)' }}>
        {isAr
          ? 'تظهر للمستخدم تحت عنوان «تمت المراجعة بواسطة فريق مركز الرفاه»، وموقّعة باسمك ومسمّاك المهني كما في توثيقك. لا تكتب تشخيصًا.'
          : 'The user sees it under "Reviewed by the Vwelfare Mental Health Center team", signed with your name and title from your verification. Do not write a diagnosis.'}
      </p>
      <textarea
        id="review-note"
        value={note}
        onChange={e => setNote(e.target.value)}
        rows={8}
        maxLength={4000}
        dir="auto"
        className="input w-full"
      />
      <p className="text-[12px] mt-1" style={{ color: 'var(--text-muted)' }}>{length} / 4000</p>
      <button type="button" onClick={submit} disabled={!valid || busy} className="btn-primary mt-4 disabled:opacity-50">
        {busy ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> : null}
        {isAr ? 'وقّع وأرسل المراجعة' : 'Sign and send review'}
      </button>
      {error && <p role="alert" className="mt-3 text-[13px] text-red-600">{error}</p>}
    </section>
  )
}
