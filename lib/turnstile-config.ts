// Shared by the server layout (which loads api.js) and lib/use-turnstile.ts.
// Kept out of the 'use client' hook file so a server component can import it.
export const TURNSTILE_SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? ''

// render=explicit stops api.js from auto-rendering `.cf-turnstile` elements;
// every widget is rendered by useTurnstile instead.
export const TURNSTILE_SCRIPT_SRC = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
