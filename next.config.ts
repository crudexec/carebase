import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Enable React strict mode for better development experience
  reactStrictMode: true,

  // Required for containerized deployments (Railway, Docker, etc.)
  output: 'standalone',
  outputFileTracingIncludes: {
    '/api/sign/**': ['./public/forms/cms-485.pdf', './public/fonts/manrope-bold.ttf'],
    '/api/care-plans/**': ['./public/forms/cms-485.pdf', './public/fonts/manrope-bold.ttf'],
  },

  // Image optimization configuration for MinIO
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: '**',
      },
    ],
  },

  // Increase body size limit for API routes (for fax PDF uploads)
  experimental: {
    serverActions: {
      bodySizeLimit: '50mb',
    },
  },
};

export default nextConfig;
