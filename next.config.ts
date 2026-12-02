import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  experimental: {
    // Phone photos are several MB and request videos up to 50 MB; the default limit is 1 MB.
    serverActions: { bodySizeLimit: "60mb" },
  },
};

export default nextConfig;
