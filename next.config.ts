import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  // The dev-only extension download zips the checked-in extension/ folder at
  // request time, so the folder has to ship with that function.
  outputFileTracingIncludes: {
    "/api/extension/download": ["./extension/**/*.{js,json,html,css,png}"],
  },
  redirects() {
    return [
      // "Lists" was renamed to "Problem Sets"; keep old bookmarks working.
      { source: "/lists", destination: "/problem-sets", permanent: true },
      // The Review page was folded into Today and the Problems "Needs review"
      // filter. Not permanent, so the path is free if a review mode comes back.
      { source: "/review", destination: "/dashboard", permanent: false },
    ];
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
