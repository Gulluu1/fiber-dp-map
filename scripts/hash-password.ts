import { createClient } from "@supabase/supabase-js";
import dotenv from "dotenv";

dotenv.config({ path: ".env.local" });

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;

const supabase = createClient(supabaseUrl, supabaseAnonKey);

async function hashPassword() {
  try {
    console.log("Hashing passwords for all users...");

    // Get all users
    const { data: users, error: fetchError } = await supabase
      .from("users")
      .select("id, username, role, password_hash");

    if (fetchError) {
      console.error("Error fetching users:", fetchError);
      return;
    }

    if (!users || users.length === 0) {
      console.log("No users found");
      return;
    }

    for (const user of users) {
      console.log(`Processing user: ${user.username} (${user.role})`);

      // Check if password is already hashed (starts with $2b$ or $2a$ or $2y$)
      const isAlreadyHashed = /^\$2[aby]\$\d+\$/.test(user.password_hash);

      if (isAlreadyHashed) {
        console.log(`  Password already hashed: ${user.password_hash.substring(0, 30)}...`);
        continue;
      }

      // Hash the plain text password using the database function
      const { data: hashedPassword, error: hashError } = await supabase.rpc("hash_password", {
        password: user.password_hash,
      });

      if (hashError || !hashedPassword) {
        console.error(`  Failed to hash password for ${user.username}:`, hashError);
        continue;
      }

      console.log(`  New hash: ${hashedPassword}`);

      // Update the user with the hashed password
      const { error: updateError } = await supabase
        .from("users")
        .update({ password_hash: hashedPassword })
        .eq("id", user.id);

      if (updateError) {
        console.error(`  Failed to update password for ${user.username}:`, updateError);
      } else {
        console.log(`  ✓ Password updated for ${user.username}`);
      }
    }

    console.log("Done!");
  } catch (err) {
    console.error("Script error:", err);
  }
}

hashPassword();