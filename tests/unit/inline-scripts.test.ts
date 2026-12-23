import { describe, expect, it } from 'vitest';
import config from '../../astro.config';

// Pages rendered on request cannot have their inline scripts listed in the Content-Security-Policy (the list is made
// from the built HTML), so the browser blocks them. That left the Keeper's Visitors screen empty.
describe('page scripts', () => {
  const limit = config.vite?.build?.assetsInlineLimit;

  it('are never written into the page', () => {
    expect(typeof limit).toBe('function');
    const script = '_astro/visitors.astro_astro_type_script_index_0_lang.abc.js';
    expect((limit as (file: string, content: Buffer) => unknown)(script, Buffer.from('import(x)'))).toBe(
      false,
    );
  });

  it('leave the rule for styles and images as it was', () => {
    expect(
      (limit as (file: string, content: Buffer) => unknown)('_astro/a.css', Buffer.from('a{}')),
    ).toBeUndefined();
  });
});
