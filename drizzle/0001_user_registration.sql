ALTER TABLE "users" ADD COLUMN "password_hash" text;
--> statement-breakpoint
INSERT INTO "roles" ("code", "name") VALUES
	('administrator', 'Administrator'),
	('manager', 'Menadžer'),
	('employee', 'Zaposleni')
ON CONFLICT ("code") DO NOTHING;
--> statement-breakpoint
INSERT INTO "departments" ("name") VALUES ('Nedodeljeno')
ON CONFLICT ("name") DO NOTHING;
