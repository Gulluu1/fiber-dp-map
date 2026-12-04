import { createClient } from "@supabase/supabase-js";
import dotenv from "dotenv";

dotenv.config({ path: ".env.local" });

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;

const supabase = createClient(supabaseUrl, supabaseAnonKey);

async function updateOwnerPassword() {
  try {
    console.log("Fetching existing owner user...");

    // Get the existing owner user
    const { data: user, error: fetchError } = await supabase
      .from("users")
      .select("id, username, role, password_hash")
      .eq("username", "Balajitelecom")
      .eq("role", "owner")
      .single();

    if (fetchError || !user) {
      console.error("Error fetching owner user:", fetchError);
      return;
    }

    console.log(`Found user: ${user.username} (${user.role})`);
    console.log(`Current password_hash: ${user.password_hash}`);

    // Check if already hashed
    const isAlreadyHashed = /^\$2[aby]\$\d+\$/.test(user.password_hash);
    if (isAlreadyHashed) {
      console.log("Password is already hashed!");
      return;
    }

    // Hash the plain text password using the database function
    const { data: hashedPassword, error: hashError } = await supabase.rpc("hash_password", {
      password: user.password_hash,
    });

    if (hashError || !hashedPassword) {
      console.error("Failed to hash password:", hashError);
      return;
    }

    console.log(`New hash: ${hashedPassword}`);

    // Update the user with the hashed password
    const { error: updateError } = await supabase
      .from("users")
      .update({ password_hash: hashedPassword })
      .eq("id", user.id);

    if (updateError) {
      console.error("Failed to update password:", updateError);
    } else {
      console.log("✓ Password updated successfully!");
    }

  } catch (err) {
    console.error("Script error:", err);
  }
}

updateOwnerPassword();