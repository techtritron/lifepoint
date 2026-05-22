import type { NextConfig } from "next";
import path from "path";
import { fileURLToPath } from "url";

/** Pin project root to this app (avoids picking parent `package-lock.json` on Windows). */
const projectRoot = path.dirname(fileURLToPath(import.meta.url));

const nextConfig = {
  output: 'standalone',
  outputFileTracingRoot: projectRoot,
  turbopack: {
    root: projectRoot,
  },
  allowedDevOrigins: [
    '*.replit.dev',
    '*.janeway.replit.dev',
    '*.spock.replit.dev',
    'localhost',
    '127.0.0.1',
    process.env.REPLIT_DOMAINS || '',
  ].filter(Boolean),
  typescript: {
    ignoreBuildErrors: false,
  },
  eslint: {
    ignoreDuringBuilds: true,
  },
  serverExternalPackages: ['mongoose', 'bcryptjs'],
  productionBrowserSourceMaps: false,
  devIndicators: {
    position: 'bottom-right',
  },
  experimental: {
    serverActions: {
      allowedOrigins: process.env.NODE_ENV === 'development' ? ['*'] : [],
    },
    serverSourceMaps: false,
    webpackMemoryOptimizations: true,
    optimizePackageImports: ['antd', '@ant-design/icons', 'date-fns', 'react-bootstrap'],
    webpackBuildWorker: true,
  },
  webpack: (config: any, { isServer }: { isServer: boolean }) => {
    if (!isServer) {
      config.resolve.fallback = {
        ...config.resolve.fallback,
        fs: false,
        net: false,
        tls: false,
        dns: false,
        child_process: false,
      };
    }
    
    if (isServer) {
      config.externals.push('mongoose', 'bcryptjs', '@node-rs/bcrypt');
    }
    
    return config;
  },
  // Do not set global no-cache on `/_next/*` — it forces every JS chunk to skip cache in the browser and makes
  // local dev (especially Turbopack + multiple tabs) crawl or appear to hang. RSC and routes control freshness.
  async rewrites() {
    return {
      beforeFiles: [],
      afterFiles: [],
      fallback: [],
    };
  },
};

export default nextConfig;
