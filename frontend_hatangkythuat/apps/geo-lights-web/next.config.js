// const path = require('path')
// /** @type {import('next').NextConfig} */
// const nextConfig = {
//   transpilePackages: ['@geo/theme', '@geo/ui', '@geo/layout', '@geo/auth', '@geo/authorization', '@geo/api-client', '@geo/types', '@geo/config', '@geo/utils', '@geo/constants', 'resium', 'cesium'],
//   // Rewrite chỉ áp dụng cho các API ngoại trừ /api/auth/* và /api/frappe/*
//   // vì những route này được xử lý nội bộ bởi Next.js route handlers
//   async rewrites() {
//     // Không có NEXT_PUBLIC_API_URL → không cần rewrite gì cả
//     if (!process.env.NEXT_PUBLIC_API_URL) return []

//     return [
//       {
//         // Loại trừ /api/auth/* và /api/frappe/* — các route nội bộ Next.js
//         source: '/api/((?!auth|frappe).+)',
//         destination: process.env.NEXT_PUBLIC_API_URL + '/api/$1',
//       },
//     ]
//   },
//   webpack: (config) => {
//     config.resolve.fallback = { fs: false }
//     const themeSrc = path.resolve(__dirname, 'node_modules/@geo/theme/src')
//     config.resolve.alias['@menu'] = path.join(themeSrc, '@menu')
//     config.resolve.alias['@core'] = path.join(themeSrc, '@core')
//     config.resolve.alias['@layouts'] = path.join(themeSrc, '@layouts')
//     config.resolve.alias['@configs'] = path.join(themeSrc, 'configs')
//     config.resolve.alias['@components'] = path.resolve(__dirname, 'src/components')
//     config.resolve.alias['@assets'] = path.join(themeSrc, 'assets')
//     // Allow @geo/theme/src/... imports from re-export stubs
//     config.resolve.alias['@geo/theme/src'] = themeSrc
//     return config
//   },
//   allowedDevOrigins: ['local-origin.dev', '*.local-origin.dev'],
// }


// module.exports = nextConfig

const path = require('path')

/** @type {import('next').NextConfig} */
const nextConfig = {
  output: 'standalone',
  typescript: { ignoreBuildErrors: true },
  eslint: { ignoreDuringBuilds: true },
  images: {
    remotePatterns: [
      { protocol: 'https', hostname: 's3.dthub.cloud' },
      { protocol: 'https', hostname: 'erp.huongtra.dthub.cloud' },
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

    // Emit real .wasm files as assets (e.g. cesium's wasm_splats_bg.wasm)
    // instead of letting them be inlined into JS.
    config.module.rules.push({
      test: /\.wasm$/,
      type: 'asset/resource',
      generator: {
        filename: 'static/wasm/[name].[contenthash][ext]',
      },
    })

    // Cesium 1.142 (Source/ ESM) bundles two ThirdParty worker files that embed
    // raw WASM bytes inline as a JS string:
    //   Source/ThirdParty/Workers/basis_transcoder.js
    //   Source/ThirdParty/Workers/zip-web-worker.js
    // When webpack pulls them into the app bundle, Next's production minifier
    // emits those bytes as octal escape sequences inside a template literal —
    // "Octal escape sequences are not allowed in template strings" — so the
    // chunk fails to parse → ChunkLoadError → blank /maps page.
    //
    // These are Web Workers; Cesium loads them at runtime from CESIUM_BASE_URL
    // ('/cesium', already served from public/cesium/Workers). They must NOT be
    // bundled. Alias them to `false` — webpack resolves that to an empty module
    // (unlike IgnorePlugin it never throws "module not found") — so the octal
    // blob never lands in the JS bundle while the runtime keeps loading the real
    // worker files. No extra loader dependency needed.
    // Resolve through pnpm's symlink so the alias keys match the real paths
    // webpack sees during resolution.
    const cesiumRoot = require('fs').realpathSync(
      path.resolve(__dirname, 'node_modules/cesium'),
    )
    const cesiumWorkersDir = path.join(
      cesiumRoot,
      'Source/ThirdParty/Workers',
    )
    config.resolve.alias = {
      ...(config.resolve.alias || {}),
      [path.join(cesiumWorkersDir, 'basis_transcoder.js')]: false,
      [path.join(cesiumWorkersDir, 'zip-web-worker.js')]: false,
    }

    // @cesium/engine statically imports { loadSpz } from "@spz-loader/core"
    // (Scene/GltfSpzLoader.js). That package inlines its ~250KB SPZ WASM decoder
    // as a JS string full of octal/hex escapes; Next's minifier re-emits it as
    // octal escapes inside a template literal — the SAME parse error as above
    // ("Octal escape sequences are not allowed in template strings") — producing
    // chunk 242f9422… which failed to load and broke /maps.
    //
    // This app never renders SPZ (Gaussian-splat) content, so GltfSpzLoader never
    // runs. Alias the package to a stub whose loadSpz throws only if ever called,
    // keeping the octal blob out of the bundle. Aliased by both package name and
    // resolved real path so the mapping applies however webpack resolves it.
    const spzStub = path.resolve(__dirname, 'webpack-stubs/spz-loader-core.js')
    config.resolve.alias['@spz-loader/core'] = spzStub
    try {
      const spzReal = require('fs').realpathSync(
        path.resolve(__dirname, 'node_modules/@spz-loader/core'),
      )
      config.resolve.alias[spzReal] = spzStub
    } catch {
      // @spz-loader/core not hoisted to this app's node_modules — the package
      // name alias above still covers it. Ignore.
    }

    return config
  },
  allowedDevOrigins: ['local-origin.dev', '*.local-origin.dev'],
}


module.exports = nextConfig

