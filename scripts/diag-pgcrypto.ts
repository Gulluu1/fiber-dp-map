import { Client } from "pg";
import dotenv from "dotenv";

dotenv.config({ path: ".env.local" });

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;
const projectRef = supabaseUrl.match(/https:\/\/([^.]+)\.supabase\.co/)?.[1];

const connectionString = `postgresql://postgres:${serviceRoleKey}@db.${projectRef}.supabase.co:5432/postgres?sslmode=require&rejectUnauthorized=false`;

async function diagnose() {
  const client = new Client({ connectionString });

  try {
    await client.connect();
    console.log("Connected to database\n");

    // 1. Check pgcrypto extension location
    const extResult = await client.query(`
      SELECT extname, extnamespace::regnamespace as schema
      FROM pg_extension
      WHERE extname = 'pgcrypto';
    `);
    console.log("1. pgcrypto extension:", extResult.rows);

    // 2. Check verify_password function definition and search_path
    const funcResult = await client.query(`
      SELECT proname, prosrc, proconfig
      FROM pg_proc
      WHERE proname = 'verify_password';
    `);
    console.log("\n2. verify_password function:", funcResult.rows);

    // 3. Check if crypt function exists and where
    const cryptResult = await client.query(`
      SELECT proname, pronamespace::regnamespace as schema
      FROM pg_proc
      WHERE proname = 'crypt';
    `);
    console.log("\n3. crypt function(s):", cryptResult.rows);

    // 4. Test crypt directly
    const testCrypt = await client.query(`
      SELECT crypt('Balaji@123', '$2a$06$3VfDgk9zGceUeecmthQNLe1p88pw65CJhUMTK5ZhUn8ES9IB2oRvq') as result;
    `);
    console.log("\n4. Direct crypt test:", testCrypt.rows);

    // 5. Test verify_password
    const testVerify = await client.query(`
      SELECT verify_password('Balaji@123', '$2a$06$3VfDgk9zGceUeecmthQNLe1p88pw65CJhUMTK5ZhUn8ES9IB2oRvq') as result;
    `);
    console.log("\n5. verify_password test:", testVerify.rows);

    // 6. Check search_path
    const spResult = await client.query(`SHOW search_path;`);
    console.log("\n6. Current search_path:", spResult.rows);

  } catch (error) {
    console.error("Error:", error);
  } finally {
    await client.end();
  }
}

diagnose();