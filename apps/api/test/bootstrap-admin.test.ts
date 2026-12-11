import { randomBytes } from "node:crypto";
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
  type MockInstance,
} from "vitest";
import { runBootstrap } from "../prisma/bootstrap-admin.js";

const mocks = vi.hoisted(() => {
  const transaction = {
    organization: { findUnique: vi.fn() },
    user: { findUnique: vi.fn(), count: vi.fn(), create: vi.fn() },
  };
  const database = { $transaction: vi.fn(), $disconnect: vi.fn() };
  return {
    transaction,
    database,
    createDatabase: vi.fn(() => database),
    readDatabaseUrl: vi.fn(),
    lockAdminChanges: vi.fn(),
  };
});

vi.mock("../src/db/client.js", () => ({
  createDatabase: mocks.createDatabase,
}));
vi.mock("../src/db/env.js", () => ({ readDatabaseUrl: mocks.readDatabaseUrl }));
vi.mock("../src/modules/users/routes.js", () => ({
  lockAdminChanges: mocks.lockAdminChanges,
}));

describe("admin bootstrap diagnostics", () => {
  let privateValue: string;
  let errorLog: MockInstance<typeof console.error>;
  let successLog: MockInstance<typeof console.log>;

  beforeEach(() => {
    vi.resetAllMocks();
    privateValue = randomBytes(24).toString("base64url");
    vi.stubEnv("BOOTSTRAP_ADMIN_EMAIL", "bootstrap-test@example.invalid");
    vi.stubEnv("BOOTSTRAP_ADMIN_NAME", "Bootstrap Test");
    vi.stubEnv("BOOTSTRAP_ADMIN_PASSWORD", privateValue);
    errorLog = vi.spyOn(console, "error").mockImplementation(() => {});
    successLog = vi.spyOn(console, "log").mockImplementation(() => {});
    mocks.createDatabase.mockReturnValue(mocks.database);
    mocks.readDatabaseUrl.mockReturnValue("local test connection");
    mocks.database.$transaction.mockImplementation((callback) =>
      callback(mocks.transaction),
    );
    mocks.transaction.organization.findUnique.mockResolvedValue({ id: 1 });
    mocks.transaction.user.findUnique.mockResolvedValue(null);
    mocks.transaction.user.count.mockResolvedValue(0);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("reports invalid input before opening a connection", async () => {
    vi.stubEnv("BOOTSTRAP_ADMIN_PASSWORD", "short");
    expect(await runBootstrap()).toBe(2);
    expect(errorLog).toHaveBeenCalledWith(
      "Kode diagnostik bootstrap AuthError.",
    );
    expect(process.env.BOOTSTRAP_ADMIN_PASSWORD).toBeUndefined();
    expect(mocks.createDatabase).not.toHaveBeenCalled();
  });

  it("leaves an existing active admin untouched", async () => {
    mocks.transaction.user.findUnique.mockResolvedValue({
      role: "ADMIN",
      isActive: true,
      organizationId: 1,
    });
    expect(await runBootstrap()).toBe(0);
    expect(successLog).toHaveBeenCalledWith(
      "Admin sudah tersedia. Data akun dipertahankan.",
    );
    expect(mocks.transaction.user.create).not.toHaveBeenCalled();
    expect(mocks.database.$disconnect).toHaveBeenCalledOnce();
  });

  it("reports an existing account conflict without overwriting it", async () => {
    mocks.transaction.user.findUnique.mockResolvedValue({
      role: "MANAGER",
      isActive: true,
      organizationId: 1,
    });
    expect(await runBootstrap()).toBe(3);
    expect(mocks.transaction.user.create).not.toHaveBeenCalled();
  });

  it.each([
    {
      label: "connection failure",
      properties: { errorCode: "P1001" },
      exit: 4,
      code: "P1001",
    },
    {
      label: "insufficient privileges",
      properties: {
        code: "P2010",
        meta: { driverAdapterError: { cause: { originalCode: "42501" } } },
      },
      exit: 5,
      code: "42501",
    },
  ])(
    "reports $label while redacting the underlying message",
    async ({ properties, exit, code }) => {
      mocks.database.$transaction.mockRejectedValue(
        Object.assign(new Error(privateValue), properties),
      );
      expect(await runBootstrap()).toBe(exit);
      expect(errorLog).toHaveBeenCalledWith(
        `Kode diagnostik bootstrap ${code}.`,
      );
      expect(JSON.stringify(errorLog.mock.calls)).not.toContain(privateValue);
      expect(mocks.database.$disconnect).toHaveBeenCalledOnce();
    },
  );

  it("reports missing configuration before opening a connection", async () => {
    mocks.readDatabaseUrl.mockReturnValue(undefined);
    expect(await runBootstrap()).toBe(6);
    expect(mocks.createDatabase).not.toHaveBeenCalled();
  });
});
