/** @type {import('next').NextConfig} */
const nextConfig = {
  // Standalone output is only needed for the Docker image; local `next start` stays supported.
  output: process.env.NEXT_OUTPUT_STANDALONE === "true" ? "standalone" : undefined,
  reactStrictMode: true,
  poweredByHeader: false,
  eslint: { ignoreDuringBuilds: true },
  async rewrites() {
    const api = process.env.BACKEND_ORIGIN ?? "http://localhost:8000";
    return [{ source: "/backend/:path*", destination: `${api}/:path*` }];
  },
};

export default nextConfig;
