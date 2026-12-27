/** Product naming, set per client at build time without code changes. */
export const BRAND = {
  name: process.env.NEXT_PUBLIC_BRAND_NAME || "DocDesk",
  tagline: process.env.NEXT_PUBLIC_BRAND_TAGLINE || "Invoice intelligence",
} as const;
