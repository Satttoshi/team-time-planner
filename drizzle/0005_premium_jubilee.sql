CREATE TABLE "strat_maps" (
	"id" serial PRIMARY KEY NOT NULL,
	"slug" text NOT NULL,
	"name" text NOT NULL,
	"sort_order" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "strat_maps_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "strat_pictures" (
	"id" serial PRIMARY KEY NOT NULL,
	"strat_id" integer NOT NULL,
	"title" text DEFAULT '' NOT NULL,
	"mime_type" text NOT NULL,
	"data" text NOT NULL,
	"sort_order" integer DEFAULT 1 NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "strat_rows" (
	"id" serial PRIMARY KEY NOT NULL,
	"strat_id" integer NOT NULL,
	"kind" text DEFAULT 'player' NOT NULL,
	"who" text DEFAULT '' NOT NULL,
	"position" text DEFAULT '' NOT NULL,
	"job" text DEFAULT '' NOT NULL,
	"color" text DEFAULT 'gray' NOT NULL,
	"sort_order" integer DEFAULT 1 NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "strats" (
	"id" serial PRIMARY KEY NOT NULL,
	"map_id" integer NOT NULL,
	"side" text NOT NULL,
	"name" text NOT NULL,
	"note" text DEFAULT '' NOT NULL,
	"sort_order" integer DEFAULT 1 NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "strat_pictures" ADD CONSTRAINT "strat_pictures_strat_id_strats_id_fk" FOREIGN KEY ("strat_id") REFERENCES "public"."strats"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "strat_rows" ADD CONSTRAINT "strat_rows_strat_id_strats_id_fk" FOREIGN KEY ("strat_id") REFERENCES "public"."strats"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "strats" ADD CONSTRAINT "strats_map_id_strat_maps_id_fk" FOREIGN KEY ("map_id") REFERENCES "public"."strat_maps"("id") ON DELETE cascade ON UPDATE no action;