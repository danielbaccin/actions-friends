import { config } from "dotenv";
config({ path: ".env.local" });
config();

import argon2 from "argon2";
import { eq } from "drizzle-orm";
import { adminUsers } from "../src/db/schema";

async function main() {
  const name = process.env.OWNER_NAME?.trim();
  const email = process.env.OWNER_EMAIL?.trim();
  const password = process.env.OWNER_PASSWORD;

  if (!name || !email || !password) {
    throw new Error("Set OWNER_NAME, OWNER_EMAIL and OWNER_PASSWORD before running this script.");
  }
  if (password.length < 12) {
    throw new Error("OWNER_PASSWORD must contain at least 12 characters.");
  }

  // Import only after dotenv has loaded DATABASE_URL.
  const { db, pool } = await import("../src/db/client");

  try {
    const emailNormalized = email.toLowerCase();
    const [existingOwner] = await db.select({ id: adminUsers.id })
      .from(adminUsers)
      .where(eq(adminUsers.role, "owner"))
      .limit(1);

    if (existingOwner) {
      throw new Error("An owner already exists. Owner bootstrap can only run once.");
    }

    const passwordHash = await argon2.hash(password, {
      type: argon2.argon2id,
      memoryCost: 19456,
      timeCost: 2,
      parallelism: 1,
    });

    await db.insert(adminUsers).values({
      name,
      email,
      emailNormalized,
      passwordHash,
      role: "owner",
      status: "active",
    });

    process.stdout.write("Initial owner created successfully.\n");
  } finally {
    await pool.end();
  }
}

main().catch((error) => {
  process.stderr.write(`${error instanceof Error ? error.message : "Owner creation failed"}\n`);
  process.exitCode = 1;
});
