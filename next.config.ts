import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // Allow dev access from any device on a private network (dev-only, ignored in production)
  allowedDevOrigins: ['192.168.*.*', '10.*.*.*', '172.*.*.*'],
  experimental: {
    // Stratbook pictures are sent through a server action (downsized to
    // well under 1 MB by the client, but above the 1 MB default with overhead)
    serverActions: { bodySizeLimit: '2mb' },
  },
};

export default nextConfig;
