// Only set this behind a proxy that overwrites the header (e.g. "x-forwarded-for" on Vercel,
// "cf-connecting-ip" on Cloudflare). Without it every client shares one sign-in counter (P-020).
export function trustedIpHeaders(value = process.env.AUTH_TRUSTED_IP_HEADER) {
  const name = value?.trim().toLowerCase() ?? "";
  return /^[a-z0-9-]{2,40}$/.test(name) ? [name] : [];
}

/** The client address from the trusted header (the first entry of a forwarded list), or null when none is configured. */
export function clientIp(headers: Headers, value = process.env.AUTH_TRUSTED_IP_HEADER): string | null {
  const [name] = trustedIpHeaders(value);
  const raw = name ? headers.get(name)?.split(",")[0]?.trim() : "";
  return raw && raw.length <= 64 ? raw : null;
}
