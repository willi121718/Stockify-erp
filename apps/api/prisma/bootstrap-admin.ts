import { createDatabase } from "../src/db/client.js";
import { readDatabaseUrl } from "../src/db/env.js";
import {
  displayName,
  emailAddress,
  newPassword,
} from "../src/modules/auth/policy.js";
import { hashPassword } from "../src/modules/auth/security.js";
import { lockAdminChanges } from "../src/modules/users/routes.js";

async function bootstrap() {
  const email = emailAddress(process.env.BOOTSTRAP_ADMIN_EMAIL);
  const name = displayName(process.env.BOOTSTRAP_ADMIN_NAME);
  const password = newPassword(process.env.BOOTSTRAP_ADMIN_PASSWORD);
  delete process.env.BOOTSTRAP_ADMIN_PASSWORD;
  const url = readDatabaseUrl("migration");
  if (!url) throw new Error("Database provisioning belum dikonfigurasi.");
  const database = createDatabase(url);

  try {
    const created = await database.$transaction(
      async (tx) => {
        await lockAdminChanges(tx);
        if (
          !(await tx.organization.findUnique({
            where: { id: 1 },
            select: { id: true },
          }))
        ) {
          throw new Error("Organisasi Stockify belum tersedia.");
        }
        const existing = await tx.user.findUnique({
          where: { email },
          select: { role: true, isActive: true, organizationId: true },
        });
        if (existing) {
          if (
            existing.role !== "ADMIN" ||
            !existing.isActive ||
            existing.organizationId !== 1
          ) {
            throw new Error(
              "Akun existing tidak memenuhi syarat admin bootstrap.",
            );
          }
          return false;
        }
        if (
          await tx.user.count({
            where: { organizationId: 1, role: "ADMIN", isActive: true },
          })
        ) {
          throw new Error(
            "Organisasi sudah memiliki admin aktif. Gunakan administrasi akun.",
          );
        }
        const passwordHash = await hashPassword(password);
        await tx.user.create({
          data: { organizationId: 1, email, name, passwordHash, role: "ADMIN" },
          select: { id: true },
        });
        return true;
      },
      { isolationLevel: "ReadCommitted" },
    );
    console.log(
      created
        ? "Admin pertama dibuat."
        : "Admin sudah tersedia. Data akun dipertahankan.",
    );
  } finally {
    await database.$disconnect();
  }
}

bootstrap().catch(() => {
  console.error(
    "Bootstrap admin gagal. Periksa input lokal, database target, dan status akun.",
  );
  process.exitCode = 1;
});
