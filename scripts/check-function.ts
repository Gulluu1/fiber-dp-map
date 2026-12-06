import { createClient } from "@supabase/supabase-js";
import dotenv from "dotenv";

dotenv.config({ path: ".env.local" });

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;

const supabase = createClient(supabaseUrl, serviceRoleKey);

async function checkFunction() {
  // Try to call verify_password directly
  const { data, error } = await supabase.rpc("verify_password", {
    input_password: "test",
    stored_hash: "test",
  });

  console.log("verify_password call:", data, error);

  // Check if function exists by trying to get its definition
  // Use a raw query
  const { data: funcs, error: funcError } = await supabase
    .rpc("get_functions", { pattern: "verify_password" });
  console.log("Functions:", funcs, funcError);
}

checkFunction();