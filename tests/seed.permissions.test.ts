import { afterEach, describe, expect, it, vi } from "vitest";
import seed from "../prisma/seed.cjs";

describe("seeded RBAC permissions", () => {
  afterEach(() => vi.restoreAllMocks());

  it("grants destination reads to Admin and Manager but not Operator", () => {
    const rolePermissions = new Map(seed.roles.map((role) => [role.code, role.permissions]));

    expect(rolePermissions.get("ADMIN")).toContain("destination:read");
    expect(rolePermissions.get("MANAGER")).toContain("destination:read");
    expect(rolePermissions.get("OPERATOR")).not.toContain("destination:read");
    expect(rolePermissions.get("ADMIN")).toContain("tour:update");
    expect(rolePermissions.get("MANAGER")).toContain("tour:update");
    expect(rolePermissions.get("OPERATOR")).not.toContain("tour:update");
  });

  it("reconciles existing role links, adds desired links, and removes stale links", async () => {
    vi.spyOn(console, "log").mockImplementation(() => {});
    const rolePermissionUpserts = vi.fn().mockResolvedValue(undefined);
    const rolePermissionDeletes = vi.fn().mockResolvedValue({ count: 1 });
    const db = {
      role: {
        upsert: vi.fn(async ({ where }: { where: { code: string } }) => ({ id: `role-${where.code}`, code: where.code })),
      },
      rolePermission: {
        findMany: vi.fn(async ({ where }: { where: { roleId: string } }) => {
          const code = where.roleId.replace("role-", "");
          const assigned = [{ permissionId: "permission-destination:read", Permission: { code: "destination:read" } }];
          return code === "OPERATOR" ? assigned : [...assigned, { permissionId: "permission-obsolete", Permission: { code: "legacy:obsolete" } }];
        }),
        deleteMany: rolePermissionDeletes,
        upsert: rolePermissionUpserts,
      },
    };
    const permissionCodes = [...new Set(seed.roles.flatMap((role) => role.permissions))];
    const permissionMap = new Map(permissionCodes.map((code) => [code, { id: `permission-${code}` }]));

    await seed.seedRoles(permissionMap, db);

    expect(db.rolePermission.findMany).toHaveBeenCalledTimes(seed.roles.length);
    expect(rolePermissionDeletes).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ roleId: "role-OPERATOR", permissionId: { in: expect.arrayContaining(["permission-destination:read"]) } }),
    }));
    expect(rolePermissionUpserts).toHaveBeenCalledWith(expect.objectContaining({
      where: { roleId_permissionId: { roleId: "role-ADMIN", permissionId: "permission-destination:read" } },
    }));
    expect(rolePermissionUpserts).toHaveBeenCalledWith(expect.objectContaining({
      where: { roleId_permissionId: { roleId: "role-MANAGER", permissionId: "permission-destination:read" } },
    }));
    expect(rolePermissionUpserts).not.toHaveBeenCalledWith(expect.objectContaining({
      where: { roleId_permissionId: { roleId: "role-OPERATOR", permissionId: "permission-destination:read" } },
    }));
    expect(rolePermissionDeletes).toHaveBeenCalledTimes(seed.roles.length);
  });
});
