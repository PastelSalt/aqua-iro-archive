/** Client IP resolution (preferring Vercel-authoritative headers) and subnet masking for audit logs. */

function firstHeaderIp(value: string | null | undefined): string {
  if (!value) return '';
  return value.split(',')[0]?.trim() ?? '';
}

/** Resolve client IP, preferring platform-authoritative proxy headers over generic XFF. */
export function clientIp(headers?: Headers | null, fallback = ''): string {
  if (!headers) return fallback.trim();
  return (
    firstHeaderIp(headers.get('x-vercel-forwarded-for')) ||
    firstHeaderIp(headers.get('x-real-ip')) ||
    firstHeaderIp(headers.get('x-forwarded-for')) ||
    fallback.trim()
  );
}

function isValidIpv4(ip: string): boolean {
  const parts = ip.split('.');
  if (parts.length !== 4) return false;
  return parts.every((p) => /^\d{1,3}$/.test(p) && Number(p) <= 255);
}

function expandIpv6(raw: string): string[] | null {
  const halves = raw.split('::');
  if (halves.length > 2) return null;
  const parseSide = (s: string) => (s === '' ? [] : s.split(':'));
  const left = parseSide(halves[0] ?? '');
  const right = halves.length === 2 ? parseSide(halves[1] ?? '') : [];
  if (halves.length === 1 && left.length !== 8) return null;
  const missing = 8 - (left.length + right.length);
  if (halves.length === 2 && missing < 1) return null;
  const full = [...left, ...Array<string>(Math.max(0, missing)).fill('0'), ...right];
  if (full.length !== 8) return null;
  const normalized: string[] = [];
  for (const g of full) {
    if (!/^[0-9a-f]{1,4}$/i.test(g)) return null;
    normalized.push(parseInt(g, 16).toString(16));
  }
  return normalized;
}

/** Mask an IP to `/16` (IPv4) or `/48` (IPv6) for low-precision audit logging without storing raw IPs. */
export function maskIpPrefix(raw: string): string {
  let s = raw.trim();
  if (!s) return '';
  if (s.startsWith('[')) {
    const end = s.indexOf(']');
    if (end !== -1) s = s.slice(1, end);
  }
  const zoneIdx = s.indexOf('%');
  if (zoneIdx !== -1) s = s.slice(0, zoneIdx);

  const mapped = /^::ffff:(\d{1,3}(?:\.\d{1,3}){3})$/i.exec(s);
  if (mapped?.[1]) s = mapped[1];

  if (isValidIpv4(s)) {
    const parts = s.split('.');
    return `${parts[0]}.${parts[1]}`;
  }
  if (s.includes(':')) {
    const groups = expandIpv6(s);
    if (!groups) return '';
    return `${groups[0]}:${groups[1]}:${groups[2]}::/48`;
  }
  return '';
}
