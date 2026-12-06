-- Run this in Supabase SQL Editor to hash the existing owner password
-- Replace 'your_current_plain_password' with the actual plain text password from the users table

-- 1. First check the current password_hash
SELECT id, username, role, password_hash, phone_number
FROM public.users
WHERE username = 'Balajitelecom' AND role = 'owner';

-- 2. Update the password_hash using crypt (bcrypt)
-- REPLACE 'your_current_plain_password' WITH THE ACTUAL PASSWORD FROM STEP 1
UPDATE public.users
SET password_hash = crypt('your_current_plain_password', gen_salt('bf'))
WHERE username = 'Balajitelecom' AND role = 'owner';

-- 3. Verify the hash was applied correctly (should start with $2b$10$...)
SELECT id, username, role, password_hash, phone_number
FROM public.users
WHERE username = 'Balajitelecom' AND role = 'owner';

-- Expected result: password_hash should look like $2b$10$xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx