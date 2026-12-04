/** @type {import('next').NextConfig} */
const nextConfig = {
  devIndicators: false,
  // Gzip would buffer the streamed LLM reply, so leave responses uncompressed.
  compress: false,
  // Forward /api/* to the Node proxy (../server.js), which holds the OpenAI key.
  async rewrites() {
    const apiUrl = process.env.API_URL ?? "http://localhost:8081";
    return [{ source: "/api/:path*", destination: `${apiUrl}/api/:path*` }];
  },
};

export default nextConfig;
