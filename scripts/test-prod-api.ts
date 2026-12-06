import { createClient } from "@supabase/supabase-js";
import dotenv from "dotenv";

dotenv.config({ path: ".env.local" });

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;

const supabase = createClient(supabaseUrl, serviceRoleKey, {
  auth: { persistSession: false }
});

async function testProdAPIFlow() {
  const username = "Balajitelecom";
  const password = "Balaji@123";

  console.log("1. Querying users table...");
  const { data: users, error } = await supabase
    .from("users")
    .select("role, password_hash")
    .eq("username", username);

  console.log("   Users:", users);
  console.log("   Error:", error);

  if (!users || users.length === 0) {
    console.log("   No users found!");
    return;
  }

  console.log("\n2. Testing verify_password for each user...");
  for (const user of users) {
    console.log(`   Testing user: ${user.role}`);
    console.log(`   Hash: ${user.password_hash}`);

    const { data: passwordMatch, error: verifyError } = await supabase.rpc(
      "verify_password",
      { password: password, stored_hash: user.password_hash }
    );

    console.log(`   verify_password result:`, passwordMatch);
    console.log(`   verify_password error:`, verifyError);

    if (!verifyError && passwordMatch) {
      console.log(`   ✓ MATCHED! Role: ${user.role}`);
    } else {
      console.log(`   ✗ NO MATCH`);
    }
  }
}

testProdAPIFlow();