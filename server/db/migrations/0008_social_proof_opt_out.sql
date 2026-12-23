ALTER TABLE "orders" ADD COLUMN IF NOT EXISTS "social_proof_opt_out" boolean DEFAULT false NOT NULL;
