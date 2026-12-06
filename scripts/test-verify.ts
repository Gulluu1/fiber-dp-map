import { createClient } from "@supabase/supabase-js";
import dotenv from "dotenv";

dotenv.config({ path: ".env.local" });

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;

const supabase = createClient(supabaseUrl, serviceRoleKey);

async function test() {
  const password = "Balaji@123";
  const hash = "$2a$06$3VfDgk9zGceUeecmthQNLe1p88pw65CJhUMTK5ZhUn8ES9IB2oRvq";

  const { data, error } = await supabase.rpc("verify_password", {
    input_password: password,
    stored_hash: hash,
  });

  console.log("Password:", password);
  console.log("Hash:", hash);
  console.log("verify_password result:", data);
  console.log("Error:", error);
}

test();