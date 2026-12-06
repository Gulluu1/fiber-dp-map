import { createClient } from "@supabase/supabase-js";
import dotenv from "dotenv";

dotenv.config({ path: ".env.local" });

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;

const supabase = createClient(supabaseUrl, serviceRoleKey);

async function diagnose() {
  // 1. Check pgcrypto extension location
  console.log("1. Checking pgcrypto extension...");
  const { data: ext, error: extErr } = await supabase
    .from("pg_extension")
    .select("extname, extnamespace::regnamespace as schema")
    .eq("extname", "pgcrypto");
  console.log("   Result:", ext, extErr);

  // 2. Check verify_password function definition
  console.log("\n2. Checking verify_password function from pg_proc...");
  const { data: proc, error: procErr } = await supabase
    .from("pg_proc")
    .select("proname, prosrc, proconfig")
    .eq("proname", "verify_password");
  console.log("   Result:", proc, procErr);

  // 3. Check crypt function
  console.log("\n3. Checking crypt function...");
  const { data: crypt, error: cryptErr } = await supabase
    .from("pg_proc")
    .select("proname, pronamespace::regnamespace as schema")
    .eq("proname", "crypt");
  console.log("   Result:", crypt, cryptErr);

  // 4. Test verify_password via RPC
  console.log("\n4. Testing verify_password RPC...");
  const { data: verify, error: verifyErr } = await supabase.rpc("verify_password", {
    input_password: "Balaji@123",
    stored_hash: "$2a$06$3VfDgk9zGceUeecmthQNLe1p88pw65CJhUMTK5ZhUn8ES9IB2oRvq",
  });
  console.log("   Result:", verify, verifyErr);

  // 5. Test crypt via RPC
  console.log("\n5. Testing crypt RPC...");
  const { data: cr, error: crErr } = await supabase.rpc("crypt", {
    password: "Balaji@123",
    salt: "$2a$06$3VfDgk9zGceUeecmthQNLe1p88pw65CJhUMTK5ZhUn8ES9IB2oRvq",
  });
  console.log("   Result:", cr, crErr);

  // 6. Test crypt directly in SQL
  console.log("\n6. Testing via raw SQL query...");
  try {
    const response = await fetch(supabaseUrl + "/rest/v1/rpc/verify_password", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        apikey: serviceRoleKey,
        Authorization: "Bearer " + serviceRoleKey,
      },
      body: JSON.stringify({
        input_password: "Balaji@123",
        stored_hash: "$2a$06$3VfDgk9zGceUeecmthQNLe1p88pw65CJhUMTK5ZhUn8ES9IB2oRvq",
      }),
    });
    const result = await response.json();
    console.log("   Raw RPC result:", result);
  } catch (e) {
    console.log("   Raw RPC error:", e);
  }
}

diagnose();