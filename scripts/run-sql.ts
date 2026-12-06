import dotenv from "dotenv";

dotenv.config({ path: ".env.local" });

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;

async function runSQL(sql: string) {
  const response = await fetch(supabaseUrl + "/rest/v1/rpc/exec_sql", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      apikey: serviceRoleKey,
      Authorization: "Bearer " + serviceRoleKey,
    },
    body: JSON.stringify({ sql }),
  });

  const result = await response.json();
  return result;
}

async function main() {
  // Enable pgcrypto
  console.log("Enabling pgcrypto...");
  const enableResult = await runSQL("CREATE EXTENSION IF NOT EXISTS pgcrypto;");
  console.log("Enable pgcrypto:", enableResult);

  // Test verify_password
  console.log("\nTesting verify_password...");
  const verifyResult = await runSQL(`
    SELECT verify_password('Balaji@123', '\$2a\$06\$3VfDgk9zGceUeecmthQNLe1p88pw65CJhUMTK5ZhUn8ES9IB2oRvq') as result;
  `);
  console.log("verify_password:", verifyResult);
}

main();