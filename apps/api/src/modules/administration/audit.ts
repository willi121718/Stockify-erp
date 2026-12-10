import { randomUUID } from "node:crypto";
import type { Prisma } from "../../generated/prisma/client.js";

type AuditAction =
  | "USER_CREATED"
  | "USER_NAME_CHANGED"
  | "USER_ROLE_CHANGED"
  | "USER_STATUS_CHANGED"
  | "USER_PASSWORD_RESET"
  | "PASSWORD_CHANGED"
  | "ORGANIZATION_NAME_CHANGED";

export function recordAudit(
  tx: Prisma.TransactionClient,
  organizationId: number,
  actorId: string,
  action: AuditAction,
  targetUserId?: string,
) {
  return tx.$executeRaw`
    INSERT INTO stockify.security_audit
      (id, organization_id, actor_id, action, target_user_id)
    VALUES
      (${randomUUID()}::uuid, ${organizationId}::smallint, ${actorId}::uuid,
       ${action}, ${targetUserId ?? null}::uuid)
  `;
}
