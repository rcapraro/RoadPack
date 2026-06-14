CREATE INDEX "dependencies_source_increment_id_idx" ON "dependencies" USING btree ("source_increment_id");--> statement-breakpoint
CREATE INDEX "dependencies_target_increment_id_idx" ON "dependencies" USING btree ("target_increment_id");--> statement-breakpoint
CREATE INDEX "increments_product_id_idx" ON "increments" USING btree ("product_id");--> statement-breakpoint
CREATE INDEX "kpis_increment_id_idx" ON "kpis" USING btree ("increment_id");