import { createClient } from "@supabase/supabase-js";
import dotenv from "dotenv";

dotenv.config({ path: ".env.local" });

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;

const supabase = createClient(supabaseUrl, supabaseAnonKey);

async function seedUsers() {
  try {
    console.log("Seeding users with hashed passwords...");

    // Default passwords - CHANGE THESE IN PRODUCTION!
    const ownerPassword = "Balaji@123";
    const engineerPassword = "Engineer@123";
    const phoneNumber = "9876543210"; // Update with actual phone numbers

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

    // Insert or update owner user
    const { error: ownerError } = await supabase.from("users").upsert({
      username: "Balajitelecom",
      role: "owner",
      phone_number: phoneNumber,
      password_hash: ownerHash,
    }, { onConflict: "username,role" });

    if (ownerError) {
      console.error("Failed to create owner user:", ownerError);
    } else {
      console.log("✓ Owner user created/updated");
    }

    // Insert or update engineer user
    const { error: engineerError } = await supabase.from("users").upsert({
      username: "Balajitelecom",
      role: "engineer",
      phone_number: phoneNumber,
      password_hash: engineerHash,
    }, { onConflict: "username,role" });

    if (engineerError) {
      console.error("Failed to create engineer user:", engineerError);
    } else {
      console.log("✓ Engineer user created/updated");
    }

    console.log("\n--- Login Credentials ---");
    console.log("Owner:     username=Balajitelecom, password=Balaji@123");
    console.log("Engineer:  username=Balajitelecom, password=Engineer@123");
    console.log("\nNote: Update phone numbers in database if needed for forgot-password flow");

  } catch (err) {
    console.error("Script error:", err);
  }
}

seedUsers();