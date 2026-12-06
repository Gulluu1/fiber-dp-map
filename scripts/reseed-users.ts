import { createClient } from "@supabase/supabase-js";
import dotenv from "dotenv";

dotenv.config({ path: ".env.local" });

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;

const supabase = createClient(supabaseUrl, serviceRoleKey, {
  auth: { persistSession: false }
});

async function reseedUsers() {
  try {
    console.log("Re-seeding users with hashed passwords...");

    const ownerPassword = "Balaji@123";
    const engineerPassword = "Engineer@123";
    const phoneNumber = "9876543210";

    // Hash passwords using the database function
    const { data: ownerHash, error: ownerHashError } = await supabase.rpc("hash_password", {
      password: ownerPassword,
    });

    const { data: engineerHash, error: engineerHashError } = await supabase.rpc("hash_password", {
      password: engineerPassword,
    });

    if (ownerHashError || !ownerHash) {
      console.error("Failed to hash owner password:", ownerHashError);
      return;
    }

    if (engineerHashError || !engineerHash) {
      console.error("Failed to hash engineer password:", engineerHashError);
      return;
    }

    console.log(`Owner hash: ${ownerHash}`);
    console.log(`Engineer hash: ${engineerHash}`);

    // First, delete existing users with this username
    const { error: deleteError } = await supabase
      .from("users")
      .delete()
      .eq("username", "Balajitelecom");

    if (deleteError) {
      console.error("Failed to delete existing users:", deleteError);
      return;
    }
    console.log("✓ Deleted existing users");

    // Insert owner user
    const { error: ownerError } = await supabase.from("users").insert({
      username: "Balajitelecom",
      role: "owner",
      phone_number: phoneNumber,
      password_hash: ownerHash,
    });

    if (ownerError) {
      console.error("Failed to create owner user:", ownerError);
    } else {
      console.log("✓ Owner user created");
    }

    // Insert engineer user
    const { error: engineerError } = await supabase.from("users").insert({
      username: "Balajitelecom",
      role: "engineer",
      phone_number: phoneNumber,
      password_hash: engineerHash,
    });

    if (engineerError) {
      console.error("Failed to create engineer user:", engineerError);
    } else {
      console.log("✓ Engineer user created");
    }

    console.log("\n--- Login Credentials ---");
    console.log("Owner:     username=Balajitelecom, password=Balaji@123");
    console.log("Engineer:  username=Balajitelecom, password=Engineer@123");

  } catch (err) {
    console.error("Script error:", err);
  }
}

reseedUsers();