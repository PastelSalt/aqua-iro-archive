/** TeleMoe's one path: POST records a beacon, GET ?stats and ?dashboard serve the Keeper. See src/server/telemoe.ts. */
import type { APIRoute } from 'astro';
import { telemoe } from '../../server/telemoe';

export const prerender = false;

export const ALL: APIRoute = ({ request }) => telemoe.handle(request);
