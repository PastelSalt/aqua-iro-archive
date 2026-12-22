-- TeleMoe's own tables (github.com/PastelSalt/telemoe). The older analytics_* tables are left as they are.
CREATE TABLE IF NOT EXISTS "telemoe_events" (
	"id" bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
	"app" text NOT NULL,
	"environment" text NOT NULL,
	"occurred_at" timestamp with time zone NOT NULL,
	"name" text NOT NULL,
	"session" text,
	"visitor" text,
	"location" text,
	"referrer" text,
	"campaign" text,
	"device" text,
	"browser" text,
	"os" text,
	"language" text,
	"country" text,
	"duration_ms" integer,
	"props" jsonb
);--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "telemoe_events_time" ON "telemoe_events" ("app","occurred_at");--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "telemoe_events_visitor" ON "telemoe_events" ("app","visitor","occurred_at") WHERE "visitor" is not null;--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "telemoe_daily" (
	"app" text NOT NULL,
	"day" date NOT NULL,
	"metric" text NOT NULL,
	"dimension" text DEFAULT '' NOT NULL,
	"value" bigint NOT NULL,
	PRIMARY KEY ("app","day","metric","dimension")
);--> statement-breakpoint
CREATE TABLE IF NOT EXISTS "telemoe_salts" (
	"app" text NOT NULL,
	"day" date NOT NULL,
	"salt" text NOT NULL,
	PRIMARY KEY ("app","day")
);
