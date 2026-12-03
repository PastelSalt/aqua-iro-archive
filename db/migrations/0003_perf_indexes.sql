CREATE INDEX "analytics_events_env_time_idx" ON "analytics_events" USING btree ("environment","occurred_at");--> statement-breakpoint
CREATE INDEX "app_errors_at_idx" ON "app_errors" USING btree ("at");--> statement-breakpoint
CREATE INDEX "messages_created_at_idx" ON "messages" USING btree ("created_at");--> statement-breakpoint
CREATE INDEX "messages_removed_at_idx" ON "messages" USING btree ("removed_at") WHERE "messages"."status" = 'removed';--> statement-breakpoint
CREATE INDEX "reports_open_msg_idx" ON "reports" USING btree ("message_id") WHERE "reports"."resolved_at" IS NULL;--> statement-breakpoint
CREATE INDEX "reports_created_at_idx" ON "reports" USING btree ("created_at");