import { Client } from "pg";
import dotenv from "dotenv";

dotenv.config({ path: ".env.local" });

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;

// Extract project ref from URL
const projectRef = supabaseUrl.match(/https:\/\/([^.]+)\.supabase\.co/)?.[1];
console.log("Project ref:", projectRef);

// Supabase direct connection
const connectionString = `postgresql://postgres:${serviceRoleKey}@db.${projectRef}.supabase.co:5432/postgres?sslmode=require&rejectUnauthorized=false`;

async function enablePgCrypto() {
  const client = new Client({ connectionString });

  try {
    await client.connect();
    console.log("Connected to database");

    // Enable pgcrypto
    const result = await client.query("CREATE EXTENSION IF NOT EXISTS pgcrypto;");
    console.log("pgcrypto enabled:", result);

    // Test crypt function
    const cryptResult = await client.query("SELECT crypt('test', '$2a$06$test') as result;");
    console.log("crypt test:", cryptResult.rows);

    // Test verify_password
    const verifyResult = await client.query(
      "SELECT verify_password('Balaji@123', '$2a$06$3VfDgk9zGceUeecmthQNLe1p88pw65CJhUMTK5ZhUn8ES9IB2oRvq') as result;"
    );
    console.log("verify_password test:", verifyResult.rows);

  } catch (error) {
    console.error("Error:", error);
  } finally {
    await client.end();
  }
}

enablePgCrypto();