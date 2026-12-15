/** @type {import('next').NextConfig} */
const nextConfig = {
  serverExternalPackages: ["firebase-admin"],
  /* The sales desk page is read from disk by its route handler, so it has
     to be shipped with that function. */
  outputFileTracingIncludes: {
    "/desk/app": ["./src/lib/desk/desk.html"],
  },
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "res.cloudinary.com",
        pathname: "/**",
      },
    ],
  },
};

export default nextConfig;
