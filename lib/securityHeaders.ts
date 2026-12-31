// Response headers for every page. They are plain data so a test can pin them.
//
// There is deliberately no `script-src`: a strict one needs a per-request
// nonce, which forces every page to render dynamically and has to be tuned
// against Clerk's scripts. The directives below block framing (clickjacking),
// plugin content and `<base>` hijacking without that cost. The README lists
// the full CSP as a production hardening step.
export const securityHeaders = [
  { key: "Content-Security-Policy", value: "frame-ancestors 'none'; base-uri 'self'; object-src 'none'" },
  // Older browsers ignore frame-ancestors but understand this one.
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
  // Browsers ignore it over plain HTTP, so it only takes effect behind HTTPS.
  { key: "Strict-Transport-Security", value: "max-age=31536000" },
];
