// Keep loopback development requests same-site for the HttpOnly SameSite cookie.
// Deployed origins remain exactly as configured.
export function apiBase() {
  const base = new URL(process.env.NEXT_PUBLIC_API_URL!);
  if (typeof window !== 'undefined') {
    const local = ['localhost', '127.0.0.1'];
    if (local.includes(base.hostname) && local.includes(window.location.hostname)) {
      base.hostname = window.location.hostname;
    }
  }
  return base.href.replace(/\/$/, '');
}
