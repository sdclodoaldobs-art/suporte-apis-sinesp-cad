import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Garante que o arquivo src/data/base_conhecimento.md seja incluído no bundle serverless da Vercel
  outputFileTracingIncludes: {
    "/api/chat": ["./src/data/**/*"],
    "/api/chamados": ["./src/data/**/*"],
  },
};

export default nextConfig;
