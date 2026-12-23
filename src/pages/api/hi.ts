/**
 * Where the pages send their visits: the same handler as ./t.ts under a name that says nothing about statistics, in
 * case a blocker's list matches the other one. /api/t stays for the Keeper's screen and for pages already open.
 */
import type { APIRoute } from 'astro';
import { telemoe } from '../../server/telemoe';

export const prerender = false;

export const ALL: APIRoute = ({ request }) => telemoe.handle(request);
