import express from "express";
import request from "supertest";
import { describe, expect, it, vi } from "vitest";

const { user } = vi.hoisted(() => ({ user: { id: "admin-1", email: "admin@laaggo.com", role: "ADMIN", dataScope: "ALL" as const, permissions: ["user:read", "user:manage", "role:read"] } }));
vi.mock("../../src/middleware/auth.middleware", () => ({ authenticate: (req: express.Request, _res: express.Response, next: express.NextFunction) => { (req as express.Request & { user: typeof user }).user = user; next(); } }));
vi.mock("../../src/middleware/admin.middleware", () => ({ requireAdmin: (_req: express.Request, _res: express.Response, next: express.NextFunction) => next() }));
vi.mock("../../src/modules/auth/management.service", () => ({ managementService: {
  listUsers: vi.fn().mockResolvedValue({ items: [], pagination: { page: 1, limit: 20, total: 0, totalPages: 0 } }),
  getUser: vi.fn(), createUser: vi.fn(), updateUser: vi.fn(), updateStatus: vi.fn(), assignRole: vi.fn(),
  listRoles: vi.fn().mockResolvedValue([]), getRole: vi.fn(), listPermissions: vi.fn().mockResolvedValue([]),
  ManagementError: class ManagementError extends Error { statusCode = 400; },
} }));

import adminRoutes from "../../src/modules/auth/admin.routes";

const makeApp = () => { const app = express(); app.use(express.json()); app.use("/admin", adminRoutes); return app; };

describe("admin management routes", () => {
  it("serves user listing to a platform admin with user:read", async () => {
    const response = await request(makeApp()).get("/admin/users");
    expect(response.status).toBe(200);
    expect(response.body.data.items).toEqual([]);
  });
  it("denies role reads when operational role:read permission is missing", async () => {
    user.permissions = ["user:read"];
    try {
      const response = await request(makeApp()).get("/admin/roles");
      expect(response.status).toBe(403);
    } finally { user.permissions = ["user:read", "user:manage", "role:read"]; }
  });
  it("validates user creation input before calling management logic", async () => {
    const response = await request(makeApp()).post("/admin/users").send({ name: "No password", email: "new@example.com" });
    expect(response.status).toBe(400);
  });
});
