import { createClient } from "@supabase/supabase-js";
import dotenv from "dotenv";

dotenv.config({ path: ".env.local" });

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;

if (!supabaseServiceKey) {
  console.error("SUPABASE_SERVICE_ROLE_KEY not found in .env.local");
  process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseServiceKey);

async function checkUsers() {
  try {
    console.log("Checking all users (admin)...");

    const { data: users, error } = await supabase
      .from("users")
      .select("*");

    if (error) {
      console.error("Error fetching users:", error);
      return;
    }

    if (!users || users.length === 0) {
      console.log("No users found");
      return;
    }

    for (const user of users) {
      console.log(`\nUser: ${user.username} (${user.role})`);
      console.log(`  ID: ${user.id}`);
      console.log(`  Phone: ${user.phone_number}`);
      console.log(`  Password hash: ${user.password_hash}`);
      const isHashed = /^\$2[aby]\$\d+\$/.test(user.password_hash);
      console.log(`  Is hashed: ${isHashed}`);
    }

  } catch (err) {
    console.error("Script error:", err);
  }
}

checkUsers();