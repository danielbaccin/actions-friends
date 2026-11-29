import { config } from "dotenv";
config({ path: ".env.local" });
config();

import argon2 from "argon2";
import { eq } from "drizzle-orm";
import { adminUsers } from "../src/db/schema";

async function main() {
  const email = process.env.RESET_ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.RESET_ADMIN_PASSWORD;

  if (!email || !password) {
    throw new Error("Set RESET_ADMIN_EMAIL and RESET_ADMIN_PASSWORD before running this script.");
  }
  if (password.length < 12) {
    throw new Error("RESET_ADMIN_PASSWORD must contain at least 12 characters.");
  }

  const { db, pool } = await import("../src/db/client");
  try {
    const passwordHash = await argon2.hash(password, {
      type: argon2.argon2id,
      memoryCost: 19456,
      timeCost: 2,
      parallelism: 1,
    });

    const updated = await db.update(adminUsers)
      .set({ passwordHash, updatedAt: new Date() })
      .where(eq(adminUsers.emailNormalized, email))
      .returning({ id: adminUsers.id });

    if (updated.length === 0) {
      throw new Error("No administrator found for that email.");
    }

    // Revoke all existing sessions after a password reset.
    const { adminSessions } = await import("../src/db/schema");
    await db.delete(adminSessions).where(eq(adminSessions.adminUserId, updated[0].id));
    process.stdout.write("Administrator password updated; existing sessions revoked.\n");
  } finally {
    await pool.end();
  }
}

main().catch((error) => {
  process.stderr.write(`${error instanceof Error ? error.message : "Password reset failed"}\n`);
  process.exitCode = 1;
});
