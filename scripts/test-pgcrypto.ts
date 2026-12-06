import { createClient } from "@supabase/supabase-js";
import dotenv from "dotenv";

dotenv.config({ path: ".env.local" });

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;

const supabase = createClient(supabaseUrl, serviceRoleKey);

async function test() {
  // Check if pgcrypto extension exists
  const { data: extensions, error: extError } = await supabase
    .from("pg_extension")
    .select("extname")
    .eq("extname", "pgcrypto");

  console.log("pgcrypto extension:", extensions, extError);

  // Try calling crypt directly
  const { data: cryptResult, error: cryptError } = await supabase.rpc("crypt", {
    password: "test",
    salt: "test",
  });
  console.log("crypt result:", cryptResult, cryptError);

  // Check verify_password function definition
  const { data: funcDef, error: funcError } = await supabase
    .from("pg_proc")
    .select("prosrc")
    .eq("proname", "verify_password");

  console.log("verify_password function:", funcDef, funcError);
}

test();