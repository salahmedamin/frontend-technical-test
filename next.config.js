const { PHASE_PRODUCTION_BUILD } = require('next/constants')

const isDev = process.env.NODE_ENV === 'development'
const apiUrl = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3005'
const apiOrigin = new URL(apiUrl).origin

const contentSecurityPolicy = [
  "default-src 'self'",
  "script-src 'self'",
  // Avatars and next/image use style attributes
  "style-src 'self' 'unsafe-inline'",
  // The second one is the same address, for live messages
  `connect-src 'self' ${apiOrigin} ${apiOrigin.replace(/^http/, 'ws')}`,
  "img-src 'self' data:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join('; ')

const securityHeaders = [
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  // Private conversations have no place in search engines. A header also covers the API
  { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
  // Hot reloading needs eval and inline scripts
  ...(isDev ? [] : [{ key: 'Content-Security-Policy', value: contentSecurityPolicy }]),
]

/** @type {import('next').NextConfig} */
const nextConfig = {
  // Next.js 15 now uses app directory by default
  // We're keeping pages directory for backward compatibility
  // but can migrate to app directory later
  eslint: {
    ignoreDuringBuilds: true,
  },
  poweredByHeader: false,
  headers: async () => [{ source: '/:path*', headers: securityHeaders }],
}

module.exports = phase => {
  // The address is written in the build: forgetting it would only show once online
  if (phase === PHASE_PRODUCTION_BUILD && !process.env.NEXT_PUBLIC_API_URL) {
    console.warn(`NEXT_PUBLIC_API_URL is not set: this build will use ${apiUrl}`)
  }
  return nextConfig
}
