/** @type {import('next').NextConfig} */
const nextConfig = {
  output: "standalone",
  typescript: { ignoreBuildErrors: true },
  eslint: { ignoreDuringBuilds: true },
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "s3.dthub.cloud" },
      { protocol: "https", hostname: "bimspace.dthub.cloud" },
      { protocol: "https", hostname: "minio.dthub.cloud" },
    ],
  },
  transpilePackages: [
    "@geo/theme",
    "@geo/ui",
    "@geo/layout",
    "@geo/auth",
    "@geo/authorization",
    "@geo/api-client",
    "@geo/types",
    "@geo/config",
    "@geo/utils",
    "@geo/constants",
    "resium",
    "cesium",
    "@spz-loader/core",
  ],

  async rewrites() {
    const apiRewrites = !process.env.NEXT_PUBLIC_API_URL
      ? []
      : [
          {
            source: "/api/((?!auth|frappe).+)",
            destination: process.env.NEXT_PUBLIC_API_URL + "/api/$1",
          },
        ];
    return [
      ...apiRewrites,
      {
        source: "/water-management",
        destination: "/drainage-management",
      },
      {
        source: "/water-management/:path*",
        destination: "/drainage-management/:path*",
      },
      {
        source: "/water-directories",
        destination: "/directories",
      },
      {
        source: "/water-directories/:path*",
        destination: "/directories/:path*",
      },
      {
        source: "/water-asset-specs",
        destination: "/asset-specs",
      },
      {
        source: "/water-asset-specs/:path*",
        destination: "/asset-specs/:path*",
      },
    ];
  },
  webpack: (config) => {
    config.resolve.fallback = { fs: false };
    
    // Patch import.meta.url in @spz-loader/core on Windows
    config.module.rules.push({
      test: /@spz-loader/,
      use: [
        {
          loader: require('path').resolve(__dirname, './src/lib/spz-loader-patch.js')
        }
      ]
    });

    return config;
  },
  allowedDevOrigins: ["local-origin.dev", "*.local-origin.dev"],
};

module.exports = nextConfig;
