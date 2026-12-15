ALTER TABLE "players" ADD COLUMN "color" text DEFAULT 'gray' NOT NULL;--> statement-breakpoint
ALTER TABLE "strat_rows" ADD COLUMN "player_id" integer;--> statement-breakpoint
ALTER TABLE "strat_rows" ADD CONSTRAINT "strat_rows_player_id_players_id_fk" FOREIGN KEY ("player_id") REFERENCES "public"."players"("id") ON DELETE set null ON UPDATE no action;