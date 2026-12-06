-- Run this in Supabase Dashboard → SQL Editor

-- 1. Enable pgcrypto extension
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 2. Recreate verify_password with explicit schema and search_path
DROP FUNCTION IF EXISTS public.verify_password(text, text);

CREATE OR REPLACE FUNCTION public.verify_password(input_password text, stored_hash text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
BEGIN
  RETURN pgcrypto.crypt(input_password, stored_hash) = stored_hash;
END;
$$;

-- 3. Recreate hash_password with explicit schema
DROP FUNCTION IF EXISTS public.hash_password(text);

CREATE OR REPLACE FUNCTION public.hash_password(password text)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_catalog
AS $$
BEGIN
  RETURN pgcrypto.crypt(password, pgcrypto.gen_salt('bf'));
END;
$$;

-- 4. Test
SELECT verify_password('Balaji@123', '$2a$06$3VfDgk9zGceUeecmthQNLe1p88pw65CJhUMTK5ZhUn8ES9IB2oRvq') as owner_test;
SELECT verify_password('Engineer@123', '$2a$06$3VfDgk9zGceUeecmthQNLe1p88pw65CJhUMTK5ZhUn8ES9IB2oRvq') as engineer_test;