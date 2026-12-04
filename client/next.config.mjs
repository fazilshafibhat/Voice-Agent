/** @type {import('next').NextConfig} */
const nextConfig = {
  devIndicators: false,
  // Gzip would buffer the streamed LLM reply, so leave responses uncompressed.
  compress: false,
};

export default nextConfig;
