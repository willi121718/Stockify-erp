import { createDatabase } from "../src/db/client.js";
import { readDatabaseUrl } from "../src/db/env.js";
import {
  AuthError,
  displayName,
  emailAddress,
  newPassword,
} from "../src/modules/auth/policy.js";
import { hashPassword } from "../src/modules/auth/security.js";
import { lockAdminChanges } from "../src/modules/users/routes.js";

class BootstrapError extends Error {
  constructor(
    public readonly exitCode: number,
    message: string,
  ) {
    super(message);
  }
}

async function bootstrap() {
  const passwordInput = process.env.BOOTSTRAP_ADMIN_PASSWORD;
  delete process.env.BOOTSTRAP_ADMIN_PASSWORD;
  const email = emailAddress(process.env.BOOTSTRAP_ADMIN_EMAIL);
  const name = displayName(process.env.BOOTSTRAP_ADMIN_NAME);
  const password = newPassword(passwordInput);
  let url: string | undefined;
  try {
    url = readDatabaseUrl("migration");
  } catch {
    throw new BootstrapError(
      6,
      "Konfigurasi database provisioning tidak valid.",
    );
  }
  if (!url)
    throw new BootstrapError(6, "Database provisioning belum dikonfigurasi.");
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
          throw new BootstrapError(6, "Organisasi Stockify belum tersedia.");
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
            throw new BootstrapError(
              3,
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
          throw new BootstrapError(
            3,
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

function reportFailure(error: unknown) {
  let failure = new BootstrapError(1, "Bootstrap admin gagal.");
  let diagnostic: string | undefined;
  if (error instanceof BootstrapError) {
    failure = error;
  } else if (error instanceof AuthError && error.status === 400) {
    diagnostic = "AuthError";
    failure = new BootstrapError(
      2,
      "Input admin tidak valid. Periksa email, nama 1–120 karakter, dan password 15–128 karakter.",
    );
  } else if (error instanceof Error) {
    const databaseError = error as Error & {
      code?: string;
      errorCode?: string;
      meta?: {
        code?: string;
        driverAdapterError?: { cause?: { originalCode?: string } };
      };
    };
    const codes = [
      databaseError.meta?.driverAdapterError?.cause?.originalCode,
      databaseError.meta?.code,
      databaseError.errorCode,
      databaseError.code,
    ];
    diagnostic = codes.find((code) =>
      /^(?:P\d{4}|\d{2}[A-Z0-9]{3}|ENOTFOUND|ECONNREFUSED|ECONNRESET|ETIMEDOUT)$/.test(
        code ?? "",
      ),
    );
    if (codes.some((code) => code === "P2002" || code === "23505")) {
      failure = new BootstrapError(3, "Akun dengan email tersebut sudah ada.");
    } else if (codes.some((code) => code === "P1010" || code === "42501")) {
      failure = new BootstrapError(
        5,
        "Role database tidak memiliki izin bootstrap.",
      );
    } else if (
      codes.some((code) =>
        /^(?:P100[0128]|P1011|P1017|P2024|08[A-Z0-9]{3}|28P01|ENOTFOUND|ECONNREFUSED|ECONNRESET|ETIMEDOUT)$/.test(
          code ?? "",
        ),
      )
    ) {
      failure = new BootstrapError(
        4,
        "Koneksi database bootstrap gagal atau tidak terverifikasi.",
      );
    }
  }
  console.error(failure.message);
  if (diagnostic) console.error(`Kode diagnostik bootstrap ${diagnostic}.`);
  return failure.exitCode;
}

export function runBootstrap() {
  return bootstrap().then(() => 0, reportFailure);
}

if (import.meta.main) process.exitCode = await runBootstrap();
