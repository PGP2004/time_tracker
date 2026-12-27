ALTER TABLE time_entries ADD COLUMN slot INTEGER;
--> statement-breakpoint
CREATE UNIQUE INDEX time_entries_date_slot_idx ON time_entries (date, slot) WHERE slot IS NOT NULL;
