import { describe, expect, it, vi } from "vitest";

import {
  requirePermission,
  requireAnyPermission,
  requireRole,
} from "../../src/middleware/rbac.middleware";

type TestUser = {
  id: string;
  email: string;
  role: string | null;
  permissions: string[];
  dataScope: "ALL" | "ASSIGNED";
};

function createMocks(user?: TestUser) {
  const req = { user } as any;

  const res = {
    status: vi.fn().mockReturnThis(),
    json: vi.fn().mockReturnThis(),
  } as any;

  const next = vi.fn();

  return { req, res, next };
}

const admin: TestUser = {
  id: "admin-1",
  email: "admin@laaggo.local",
  role: "ADMIN",
  dataScope: "ALL",
  permissions: [
    "tour:create",
    "tour:read",
    "tour:update",
    "tour:delete",
    "booking:read",
  ],
};

const manager: TestUser = {
  id: "manager-1",
  email: "manager@laaggo.local",
  role: "MANAGER",
  dataScope: "ALL",
  permissions: [
    "tour:create",
    "tour:read",
    "tour:update",
    "booking:read",
  ],
};

const operator: TestUser = {
  id: "operator-1",
  email: "operator@laaggo.local",
  role: "OPERATOR",
  dataScope: "ASSIGNED",
  permissions: ["tour:read", "booking:read"],
};

describe("RBAC Middleware", () => {
  describe("requirePermission", () => {
    it("returns 401 for unauthenticated requests", () => {
      const { req, res, next } = createMocks();

      requirePermission("tour:read")(req, res, next);

      expect(res.status).toHaveBeenCalledWith(401);
      expect(next).not.toHaveBeenCalled();
    });

    it("allows a user with the required permission", () => {
      const { req, res, next } = createMocks(admin);

      requirePermission("tour:create")(req, res, next);

      expect(next).toHaveBeenCalledOnce();
      expect(res.status).not.toHaveBeenCalled();
    });

    it("returns 403 when permission is missing", () => {
      const { req, res, next } = createMocks(operator);

      requirePermission("tour:create")(req, res, next);

      expect(res.status).toHaveBeenCalledWith(403);
      expect(next).not.toHaveBeenCalled();
    });

    it("requires every specified permission", () => {
      const { req, res, next } = createMocks(manager);

      requirePermission(
        "tour:update",
        "tour:delete"
      )(req, res, next);

      expect(res.status).toHaveBeenCalledWith(403);
      expect(next).not.toHaveBeenCalled();
    });

    it("allows a user with all specified permissions", () => {
      const { req, res, next } = createMocks(admin);

      requirePermission(
        "tour:update",
        "tour:delete"
      )(req, res, next);

      expect(next).toHaveBeenCalledOnce();
    });

    it("rejects an empty permission requirement", () => {
      expect(() => requirePermission()).toThrow();
    });
  });

  describe("requireAnyPermission", () => {
    it("returns 401 for unauthenticated requests", () => {
      const { req, res, next } = createMocks();

      requireAnyPermission(
        "tour:read",
        "booking:read"
      )(req, res, next);

      expect(res.status).toHaveBeenCalledWith(401);
      expect(next).not.toHaveBeenCalled();
    });

    it("allows access when at least one permission matches", () => {
      const { req, res, next } = createMocks(operator);

      requireAnyPermission(
        "tour:create",
        "tour:read"
      )(req, res, next);

      expect(next).toHaveBeenCalledOnce();
    });

    it("returns 403 when no permissions match", () => {
      const { req, res, next } = createMocks(operator);

      requireAnyPermission(
        "tour:create",
        "tour:delete"
      )(req, res, next);

      expect(res.status).toHaveBeenCalledWith(403);
      expect(next).not.toHaveBeenCalled();
    });

    it("rejects an empty permission requirement", () => {
      expect(() => requireAnyPermission()).toThrow();
    });
  });

  describe("requireRole", () => {
    it("returns 401 for unauthenticated requests", () => {
      const { req, res, next } = createMocks();

      requireRole("ADMIN")(req, res, next);

      expect(res.status).toHaveBeenCalledWith(401);
      expect(next).not.toHaveBeenCalled();
    });

    it("allows the required role", () => {
      const { req, res, next } = createMocks(admin);

      requireRole("ADMIN")(req, res, next);

      expect(next).toHaveBeenCalledOnce();
    });

    it("allows one of multiple roles", () => {
      const { req, res, next } = createMocks(manager);

      requireRole("ADMIN", "MANAGER")(req, res, next);

      expect(next).toHaveBeenCalledOnce();
    });

    it("returns 403 for unauthorized roles", () => {
      const { req, res, next } = createMocks(operator);

      requireRole("ADMIN", "MANAGER")(req, res, next);

      expect(res.status).toHaveBeenCalledWith(403);
      expect(next).not.toHaveBeenCalled();
    });

    it("returns 403 for a user without a role", () => {
      const { req, res, next } = createMocks({
        ...operator,
        role: null,
      });

      requireRole("ADMIN")(req, res, next);

      expect(res.status).toHaveBeenCalledWith(403);
      expect(next).not.toHaveBeenCalled();
    });

    it("rejects an empty role requirement", () => {
      expect(() => requireRole()).toThrow();
    });
  });
});
