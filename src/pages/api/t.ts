/** TeleMoe: GET ?stats and ?dashboard serve the Keeper (visits arrive at ./hi.ts). See src/server/telemoe.ts. */
import type { APIRoute } from 'astro';
import { telemoe } from '../../server/telemoe';

export const prerender = false;

export const ALL: APIRoute = ({ request }) => telemoe.handle(request);
