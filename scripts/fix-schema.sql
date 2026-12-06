-- Run in Supabase Dashboard → SQL Editor

-- 1. Drop the unique constraint on username alone
ALTER TABLE public.users DROP CONSTRAINT IF EXISTS users_username_key;

-- 2. Add composite unique constraint on (username, role)
ALTER TABLE public.users ADD CONSTRAINT users_username_role_key UNIQUE (username, role);

-- 3. Verify
SELECT conname, pg_get_constraintdef(oid)
FROM pg_constraint
WHERE conrelid = 'public.users'::regclass AND contype = 'u';