/** @type {import('next').NextConfig} */
const nextConfig = {
  serverExternalPackages: ["firebase-admin", "@sparticuz/chromium", "puppeteer-core", "nodemailer"],
  /* The sales desk page is read from disk by its route handler, so it has
     to be shipped with that function. */
  outputFileTracingIncludes: {
    "/desk/app": ["./src/lib/desk/desk.html"],
    // The browser that photographs websites for the desk's review tab.
    "/api/desk/shot": ["./node_modules/@sparticuz/chromium/bin/**"],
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
