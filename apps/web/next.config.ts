import type { NextConfig } from 'next';

// Static export served by Firebase Hosting; /c/** is rewritten to c.html (see firebase.json).
const nextConfig: NextConfig = {
  output: 'export',
  images: { unoptimized: true },
};

export default nextConfig;
