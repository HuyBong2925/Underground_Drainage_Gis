/** @type {import('next').NextConfig} */
const nextConfig = {
  output: 'standalone',
  images: {
    remotePatterns: [
      { protocol: 'https', hostname: 's3.dthub.cloud' },
      { protocol: 'https', hostname: 'bimspace.dthub.cloud' },
      { protocol: 'https', hostname: 'minio.dthub.cloud' },
    ],
  },
  transpilePackages: ['@geo/theme', '@geo/ui', '@geo/layout', '@geo/auth', '@geo/authorization', '@geo/api-client', '@geo/types', '@geo/config', '@geo/utils', '@geo/constants', 'resium', 'cesium'],
  // Rewrite chỉ áp dụng cho các API ngoại trừ /api/auth/* và /api/frappe/*
  // vì những route này được xử lý nội bộ bởi Next.js route handlers
  async rewrites() {
    // Không có NEXT_PUBLIC_API_URL → không cần rewrite gì cả
    if (!process.env.NEXT_PUBLIC_API_URL) return []

    return [
      {
        // Loại trừ /api/auth/* và /api/frappe/* — các route nội bộ Next.js
        source: '/api/((?!auth|frappe).+)',
        destination: process.env.NEXT_PUBLIC_API_URL + '/api/$1',
      },
    ]
  },
  webpack: (config) => {
    config.resolve.fallback = { fs: false }
    return config
  },
  allowedDevOrigins: ['local-origin.dev', '*.local-origin.dev'],
}


module.exports = nextConfig
