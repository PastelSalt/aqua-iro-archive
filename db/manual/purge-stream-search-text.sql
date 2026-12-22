-- One-off (2026-12-22): removes the search text the stream_search event used to send.
-- Run it by hand AFTER the site with the fix is deployed (the old code keeps adding rows). Safe to run twice.
-- Not in db/migrations on purpose: CI applies those to production on every push.
-- Run: paste into the Neon SQL editor, or
--   psql "<unpooled connection string>" -v ON_ERROR_STOP=1 -f db/manual/purge-stream-search-text.sql

-- what is there now
SELECT
  (SELECT count(*) FROM analytics_events WHERE event = 'stream_search' AND props ? 'q') AS events_with_text,
  (SELECT count(*) FROM analytics_daily WHERE metric = 'prop' AND starts_with(dimension, 'stream_search.q=')) AS daily_rows_with_text;

BEGIN;

-- raw events: drop the text, keep the search and its length
UPDATE analytics_events
SET props = NULLIF(props - 'q', '{}'::jsonb)
WHERE event = 'stream_search' AND props ? 'q';

-- daily totals (kept for good): delete the per-term rows; the number of searches is in other rows and stays
DELETE FROM analytics_daily
WHERE metric = 'prop' AND starts_with(dimension, 'stream_search.q=');

COMMIT;

-- both must be 0
SELECT
  (SELECT count(*) FROM analytics_events WHERE event = 'stream_search' AND props ? 'q') AS events_with_text,
  (SELECT count(*) FROM analytics_daily WHERE metric = 'prop' AND starts_with(dimension, 'stream_search.q=')) AS daily_rows_with_text;
