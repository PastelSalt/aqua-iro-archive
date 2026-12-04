/** Admin guard + no-store for /keeper (EXECUTIONPLAN §15.2). Prerendered pages pass straight through. */
import { defineMiddleware } from 'astro:middleware';

export const onRequest = defineMiddleware(async (ctx, next) => {
  if (ctx.isPrerendered) return next();
  const p = ctx.url.pathname.replace(/\/+$/, '') || '/';
  const isKeeperPage = p === '/keeper' || p.startsWith('/keeper/');
  const open = p === '/keeper/login' || p === '/keeper/two-factor';
  const needsAdmin =
    (isKeeperPage && !open) || p.startsWith('/api/admin') || p.startsWith('/_actions/keeper.');
  const needsSession = p === '/keeper/two-factor/setup';
  // `astro dev` with KEEPER_PREVIEW=1 only (compiled out of builds): a stand-in admin, no sign-in
  if (import.meta.env.DEV && (needsAdmin || needsSession)) {
    const { keeperPreview, PREVIEW_ADMIN } = await import('./server/dev/preview');
    if (keeperPreview()) {
      ctx.locals.admin = PREVIEW_ADMIN;
      return next();
    }
  }
  if (needsAdmin || needsSession) {
    const { auth } = await import('./server/auth');
    const s = await auth().api.getSession({ headers: ctx.request.headers });
    if (!s)
      return isKeeperPage ? ctx.redirect('/keeper/login') : new Response('Unauthorized', { status: 401 });
    const user = s.user as { id: string; email: string; name: string; twoFactorEnabled?: boolean | null };
    if (needsAdmin && !user.twoFactorEnabled)
      return isKeeperPage
        ? ctx.redirect('/keeper/two-factor/setup')
        : new Response('2FA required', { status: 403 });
    ctx.locals.admin = user;
  }
  const res = await next();
  if (isKeeperPage || p.startsWith('/api/admin')) {
    res.headers.set('Cache-Control', 'no-store');
    res.headers.set('X-Robots-Tag', 'noindex, nofollow');
    res.headers.set('Cross-Origin-Resource-Policy', 'same-origin');
  }
  return res;
});
