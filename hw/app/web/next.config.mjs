/** @type {import("next").NextConfig} */
export default {
  compress: false, // Deliver short SSE drafts immediately.
  experimental: { cpus: 2 },
};
