import type { NextConfig } from "next";

/**
 * Remote images are allow-listed to the real site's own origins and CDNs, the same set
 * `check:brand` and `check:data` enforce. Unsplash search strings are pinned to the exact
 * crops the dataset uses (hero, finale) plus the bare tile URLs.
 */
const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "images.unsplash.com",
        pathname: "/photo-*",
        search: "",
      },
      {
        protocol: "https",
        hostname: "images.unsplash.com",
        pathname: "/photo-*",
        search: "?auto=format&fit=crop&w=2800&q=80",
      },
      {
        protocol: "https",
        hostname: "images.unsplash.com",
        pathname: "/photo-*",
        search: "?auto=format&fit=crop&w=2400&q=80",
      },
      {
        protocol: "https",
        hostname: "v2studio.greedyadventures.com",
        pathname: "/api/public/media/*",
        search: "",
      },
      {
        protocol: "https",
        hostname: "v2studio.greedyadventures.com",
        pathname: "/brand/*",
        search: "",
      },
      {
        protocol: "https",
        hostname: "greedyadventures.com",
        pathname: "/_next/static/immutable/media/*",
        search: "",
      },
    ],
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
