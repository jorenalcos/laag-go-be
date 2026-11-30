import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import express, { type Express } from "express";
import request from "supertest";
import jwt from "jsonwebtoken";

const JWT_SECRET = "test-only-laaggo-jwt-secret-at-least-32-characters";

const mocks = vi.hoisted(() => ({
  findAuthContextById: vi.fn(),
  findMany: vi.fn(),
  count: vi.fn(),
  findById: vi.fn(),
  update: vi.fn(),
}));

vi.mock("../../src/modules/auth/auth.repository", () => ({
  authRepository: {
    findAuthContextById: mocks.findAuthContextById,
  },
}));

vi.mock("../../src/modules/inquiries/inquiry.repository", () => ({
  inquiryRepository: {
    findMany: mocks.findMany,
    count: mocks.count,
    findById: mocks.findById,
    update: mocks.update,
    findPublishedTour: vi.fn(),
    findPublishedTemplate: vi.fn(),
    createWithItinerary: vi.fn(),
  },
}));

let app: Express;

const operator = {
  id: "operator-001",
  email: "operator@laaggo.com",
  role: "OPERATOR",
  dataScope: "ASSIGNED" as const,
  permissions: ["inquiry:read", "inquiry:update"],
};

const admin = {
  id: "admin-001",
  email: "admin@laaggo.com",
  role: "ADMIN",
  dataScope: "ALL" as const,
  permissions: ["inquiry:read", "inquiry:update"],
};

const manager = {
  id: "manager-001",
  email: "manager@laaggo.com",
  role: "MANAGER",
  dataScope: "ALL" as const,
  permissions: ["inquiry:read", "inquiry:update"],
};

const inquiry = {
  id: "inquiry-001",
  assignedUserId: operator.id,
  guestName: "John Doe",
  guestEmail: "john@example.com",
  guestPhone: "09123456789",
  status: "NEW",
  internalNotes: null,
};

function createToken(user: typeof operator | typeof admin | typeof manager) {
  return jwt.sign(
    {
      sub: user.id,
      email: user.email,
    },
    JWT_SECRET,
    { expiresIn: "1h" },
  );
}

describe("Inquiry Routes - RBAC and Data Scope", () => {
  beforeAll(async () => {
    process.env.JWT_SECRET = JWT_SECRET;

    const { inquiryRoutes } = await import(
      "../../src/modules/inquiries/inquiry.routes"
    );

    app = express();
    app.use(express.json());
    app.use("/inquiries", inquiryRoutes);
  });

  beforeEach(() => {
    vi.clearAllMocks();

    mocks.findAuthContextById.mockImplementation(async (userId: string) => {
      const users = [operator, admin, manager];
      const user = users.find((item) => item.id === userId);

      if (!user) return null;

      return {
        id: user.id,
        email: user.email,
        status: "ACTIVE",
        Role: {
          code: user.role,
          dataScope: user.dataScope,
          RolePermission: user.permissions.map((code) => ({
            Permission: { code },
          })),
        },
      };
    });

    mocks.findMany.mockResolvedValue([inquiry]);
    mocks.count.mockResolvedValue(1);
    mocks.findById.mockResolvedValue(inquiry);
    mocks.update.mockResolvedValue({
      ...inquiry,
      internalNotes: "Updated by operator",
    });
  });

  describe("GET /inquiries", () => {
    it("should allow an Operator to list assigned inquiries", async () => {
      const response = await request(app)
        .get("/inquiries")
        .set("Authorization", `Bearer ${createToken(operator)}`);

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);

      expect(mocks.findMany).toHaveBeenCalledWith(
        expect.any(Object),
        {
          userId: operator.id,
          dataScope: "ASSIGNED",
        },
      );
    });

    it("should allow an Admin to list all inquiries", async () => {
      const response = await request(app)
        .get("/inquiries")
        .set("Authorization", `Bearer ${createToken(admin)}`);

      expect(response.status).toBe(200);

      expect(mocks.findMany).toHaveBeenCalledWith(
        expect.any(Object),
        {
          userId: admin.id,
          dataScope: "ALL",
        },
      );
    });

    it("should allow a Manager to list all inquiries", async () => {
      const response = await request(app)
        .get("/inquiries")
        .set("Authorization", `Bearer ${createToken(manager)}`);

      expect(response.status).toBe(200);

      expect(mocks.findMany).toHaveBeenCalledWith(
        expect.any(Object),
        {
          userId: manager.id,
          dataScope: "ALL",
        },
      );
    });

    it("should reject unauthenticated requests", async () => {
      const response = await request(app).get("/inquiries");

      expect(response.status).toBe(401);
      expect(mocks.findMany).not.toHaveBeenCalled();
    });
  });

  describe("GET /inquiries/:id", () => {
    it("should allow an Operator to view an assigned inquiry", async () => {
      const response = await request(app)
        .get("/inquiries/inquiry-001")
        .set("Authorization", `Bearer ${createToken(operator)}`);

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);

      expect(mocks.findById).toHaveBeenCalledWith(
        "inquiry-001",
        {
          userId: operator.id,
          dataScope: "ASSIGNED",
        },
      );
    });

    it("should return 404 when an Operator requests another user's inquiry", async () => {
      mocks.findById.mockResolvedValue(null);

      const response = await request(app)
        .get("/inquiries/inquiry-002")
        .set("Authorization", `Bearer ${createToken(operator)}`);

      expect(response.status).toBe(404);
      expect(response.body.success).toBe(false);
    });

    it("should allow an Admin to view any inquiry", async () => {
      const response = await request(app)
        .get("/inquiries/inquiry-002")
        .set("Authorization", `Bearer ${createToken(admin)}`);

      expect(response.status).toBe(200);

      expect(mocks.findById).toHaveBeenCalledWith(
        "inquiry-002",
        {
          userId: admin.id,
          dataScope: "ALL",
        },
      );
    });

    it("should allow a Manager to view any inquiry", async () => {
      const response = await request(app)
        .get("/inquiries/inquiry-002")
        .set("Authorization", `Bearer ${createToken(manager)}`);

      expect(response.status).toBe(200);

      expect(mocks.findById).toHaveBeenCalledWith(
        "inquiry-002",
        {
          userId: manager.id,
          dataScope: "ALL",
        },
      );
    });
  });

  describe("PATCH /inquiries/:id", () => {
    it("should allow an Operator to update an assigned inquiry", async () => {
      const response = await request(app)
        .patch("/inquiries/inquiry-001")
        .set("Authorization", `Bearer ${createToken(operator)}`)
        .send({
          internalNotes: "Updated by operator",
        });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);

      expect(mocks.update).toHaveBeenCalledWith(
        "inquiry-001",
        {
          internalNotes: "Updated by operator",
        },
        {
          userId: operator.id,
          dataScope: "ASSIGNED",
        },
      );
    });

    it("should reject an Operator updating another user's inquiry", async () => {
      mocks.findById.mockResolvedValue(null);

      const response = await request(app)
        .patch("/inquiries/inquiry-002")
        .set("Authorization", `Bearer ${createToken(operator)}`)
        .send({
          internalNotes: "Unauthorized update",
        });

      expect(response.status).toBe(404);
      expect(mocks.update).not.toHaveBeenCalled();
    });

    it("should allow an Admin to update any inquiry", async () => {
      const response = await request(app)
        .patch("/inquiries/inquiry-002")
        .set("Authorization", `Bearer ${createToken(admin)}`)
        .send({
          internalNotes: "Admin update",
        });

      expect(response.status).toBe(200);

      expect(mocks.update).toHaveBeenCalledWith(
        "inquiry-002",
        {
          internalNotes: "Admin update",
        },
        {
          userId: admin.id,
          dataScope: "ALL",
        },
      );
    });

    it("should allow a Manager to update any inquiry", async () => {
      const response = await request(app)
        .patch("/inquiries/inquiry-002")
        .set("Authorization", `Bearer ${createToken(manager)}`)
        .send({
          internalNotes: "Manager update",
        });

      expect(response.status).toBe(200);

      expect(mocks.update).toHaveBeenCalledWith(
        "inquiry-002",
        {
          internalNotes: "Manager update",
        },
        {
          userId: manager.id,
          dataScope: "ALL",
        },
      );
    });
  });

  describe("Permission checks", () => {
    it("should reject a user without inquiry:read permission", async () => {
      mocks.findAuthContextById.mockResolvedValue({
        id: "restricted-001",
        email: "restricted@laaggo.com",
        status: "ACTIVE",
        Role: {
          code: "CUSTOM",
          dataScope: "ALL",
          RolePermission: [],
        },
      });

      const token = jwt.sign(
        {
          sub: "restricted-001",
          email: "restricted@laaggo.com",
        },
        JWT_SECRET,
        { expiresIn: "1h" },
      );

      const response = await request(app)
        .get("/inquiries")
        .set("Authorization", `Bearer ${token}`);

      expect(response.status).toBe(403);
      expect(mocks.findMany).not.toHaveBeenCalled();
    });
  });
});
