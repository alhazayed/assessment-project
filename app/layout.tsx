import type { Viewport } from 'next'
import { headers } from 'next/headers'
import { Inter, Tajawal } from 'next/font/google'
import './globals.css'
import { getLanguage } from '@/lib/get-language'
import { Analytics } from '@vercel/analytics/react'
import { SpeedInsights } from '@vercel/speed-insights/next'
import { QueryClientProviderWrapper } from '@/components/providers/query-client-provider'
import * as Sentry from '@sentry/nextjs'
import NativeBootstrap from '@/components/native/NativeBootstrap'
import { TURNSTILE_SCRIPT_SRC } from '@/lib/turnstile-config'

const inter = Inter({
  subsets: ['latin'],
  weight: ['300', '400', '500', '600', '700', '800'],
  variable: '--font-inter',
  display: 'swap',
})

const tajawal = Tajawal({
  subsets: ['arabic'],
  weight: ['300', '400', '500', '700', '800'],
  variable: '--font-tajawal',
  display: 'swap',
})

// Explicit viewport so the layout scales to every device and extends into the
// safe areas (notch / Dynamic Island / status + navigation bars) of the native
// shell. viewport-fit=cover is what makes env(safe-area-inset-*) resolve to real
// values; paired with the .safe-* utilities in globals.css.
export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#12273C',
}

import { rootSiteMetadata } from '@/lib/public-metadata'

export const metadata = rootSiteMetadata()

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const lang = await getLanguage()
  const headersList = await headers()
  const nonce = headersList.get('x-nonce') || ''

  return (
    <html lang={lang} dir={lang === 'ar' ? 'rtl' : 'ltr'} className={`${inter.variable} ${tajawal.variable}`} suppressHydrationWarning>
      {/* Anti-flash: apply saved dark preference before first paint */}
      <head>
        <script nonce={nonce} dangerouslySetInnerHTML={{ __html: `(function(){try{var t=localStorage.getItem('vw-theme');var d=window.matchMedia('(prefers-color-scheme:dark)').matches;if(t==='dark'||(t===null&&d)){document.documentElement.classList.add('dark')}}catch(e){}})()` }} />
        {/* render=explicit: widgets are rendered only by lib/use-turnstile.ts. Without
            it api.js also auto-renders any .cf-turnstile element and the two fight,
            leaving the CAPTCHA spinning forever. */}
        <script nonce={nonce} src={TURNSTILE_SCRIPT_SRC} async defer></script>
      </head>
      <body suppressHydrationWarning>
        <QueryClientProviderWrapper>
          <a
            href="#main-content"
            className="sr-only focus:not-sr-only focus:absolute focus:top-4 focus:start-4 focus:z-50 focus:px-4 focus:py-2 focus:bg-white focus:text-blue-700 focus:rounded focus:shadow-lg"
          >
            {lang === 'ar' ? 'تخطي إلى المحتوى الرئيسي' : 'Skip to main content'}
          </a>
          {children}
          <Analytics />
          <SpeedInsights />
          <NativeBootstrap />
        </QueryClientProviderWrapper>
      </body>
    </html>
  )
}
