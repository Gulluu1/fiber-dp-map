import { createClient } from "@supabase/supabase-js";
import dotenv from "dotenv";

dotenv.config({ path: ".env.local" });

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;

const supabase = createClient(supabaseUrl, serviceRoleKey);

async function enablePgCrypto() {
  // Execute raw SQL to enable pgcrypto
  const { data, error } = await supabase.rpc("exec_sql", {
    sql: "CREATE EXTENSION IF NOT EXISTS pgcrypto;",
  });

  console.log("Enable pgcrypto result:", data, error);

  // Test crypt function
  const { data: cryptResult, error: cryptError } = await supabase.rpc("crypt", {
    password: "test",
    salt: "$2a$06$test",
  });
  console.log("crypt test:", cryptResult, cryptError);

  // Test verify_password
  const { data: verifyResult, error: verifyError } = await supabase.rpc("verify_password", {
    input_password: "Balaji@123",
    stored_hash: "$2a$06$3VfDgk9zGceUeecmthQNLe1p88pw65CJhUMTK5ZhUn8ES9IB2oRvq",
  });
  console.log("verify_password test:", verifyResult, verifyError);
}

enablePgCrypto();