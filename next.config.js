/** @type {import('next').NextConfig} */
const nextConfig = {
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "**.supabase.co" },
      { protocol: "https", hostname: "res.cloudinary.com" },
    ],
  },
    async rewrites() {
    return {
      beforeFiles: [
        {
          source: "/validation-key.txt",
          has: [{ type: "host", value: "sossa-v19-testnet.vercel.app" }],
          destination: "/validation-key-testnet.txt",
        },
      ],
    };
  },
  // ignoreBuildErrors REMOVED - build must pass type-check
};
module.exports = nextConfig;
