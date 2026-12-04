import { describe, expect, it, vi } from 'vitest';

vi.mock('astro:env/server', () => ({ CRON_SECRET: 'cron-secret-value' }));

const { validateSafeRegex } = await import('../../src/server/board/safe-regex');
const { clientIp, maskIpPrefix } = await import('../../src/server/ip');
const { cleanIsoDate } = await import('../../src/server/board/moderation');
const { isCronAuthorized } = await import('../../src/server/cron-auth');

describe('validateSafeRegex (SEC-04)', () => {
  it('accepts safe word/phrase patterns', () => {
    expect(validateSafeRegex('\\baqua+\\b')).toBeNull();
    expect(validateSafeRegex('https?:\\/\\/\\S+')).toBeNull();
    expect(validateSafeRegex('(?:spam|scam)')).toBeNull();
    expect(validateSafeRegex('a+?b')).toBeNull();
  });

  it('rejects empty, oversized, invalid, lookaround-quantified, backreference, and ReDoS patterns', () => {
    expect(validateSafeRegex('')).toMatch(/characters/);
    expect(validateSafeRegex('a'.repeat(101))).toMatch(/characters/);
    expect(validateSafeRegex('[unclosed')).toMatch(/Invalid/);
    expect(validateSafeRegex('(a+)+b')).toMatch(/Nested/);
    expect(validateSafeRegex('((a+)b)+')).toMatch(/Nested/);
    expect(validateSafeRegex('(a|a?)+')).toMatch(/alternations/);
    expect(validateSafeRegex('(a|b){3}')).toMatch(/alternations/);
    expect(validateSafeRegex('(a)\\1')).toMatch(/Backreferences/);
    expect(validateSafeRegex('(?=.*foo)bar')).toMatch(/lookarounds/);
  });
});

describe('clientIp & maskIpPrefix (SEC-03 / SEC-07)', () => {
  it('prefers platform-authoritative proxy headers over XFF', () => {
    const h = new Headers({
      'x-vercel-forwarded-for': '203.0.113.9, 10.0.0.1',
      'x-real-ip': '198.51.100.2',
      'x-forwarded-for': '1.2.3.4',
    });
    expect(clientIp(h, '127.0.0.1')).toBe('203.0.113.9');
    expect(
      clientIp(new Headers({ 'x-real-ip': '198.51.100.2', 'x-forwarded-for': '1.2.3.4' }), '127.0.0.1'),
    ).toBe('198.51.100.2');
    expect(clientIp(new Headers(), ' 127.0.0.1 ')).toBe('127.0.0.1');
  });

  it('masks IPv4 to /16 and IPv6 to /48', () => {
    expect(maskIpPrefix('203.0.113.9')).toBe('203.0');
    expect(maskIpPrefix('::ffff:198.51.100.42')).toBe('198.51');
    expect(maskIpPrefix('2001:0db8:85a3::8a2e:0370:7334')).toBe('2001:db8:85a3::/48');
    expect(maskIpPrefix('[2001:db8:1::1]%eth0')).toBe('2001:db8:1::/48');
    expect(maskIpPrefix('::1')).toBe('0:0:0::/48');
    expect(maskIpPrefix('')).toBe('');
    expect(maskIpPrefix('not-an-ip')).toBe('');
  });
});

describe('cleanIsoDate (SEC-06)', () => {
  it('accepts valid YYYY-MM-DD dates and rejects invalid calendar dates', () => {
    expect(cleanIsoDate('2026-12-04')).toBe('2026-12-04');
    expect(cleanIsoDate('2024-02-29')).toBe('2024-02-29');
    expect(cleanIsoDate('2026-02-29')).toBeNull();
    expect(cleanIsoDate('2026-02-31')).toBeNull();
    expect(cleanIsoDate('bad-date')).toBeNull();
    expect(cleanIsoDate('')).toBeNull();
  });
});

describe('isCronAuthorized (SEC-02)', () => {
  it('checks Bearer token with constant-time comparison', () => {
    expect(isCronAuthorized('Bearer cron-secret-value')).toBe(true);
    expect(isCronAuthorized('Bearer wrong-secret-value')).toBe(false);
    expect(isCronAuthorized('cron-secret-value')).toBe(false);
    expect(isCronAuthorized(null)).toBe(false);
    expect(isCronAuthorized('Bearer test', '')).toBe(false);
  });
});
