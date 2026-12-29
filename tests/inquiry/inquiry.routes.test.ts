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
  findActiveAssigneeById: vi.fn(),
  findActiveAssignees: vi.fn(),
  assignUser: vi.fn(),
  findAssignmentHistory: vi.fn(),
    findOrganizationBySlug: vi.fn(),
  findMembership: vi.fn(),
}));

vi.mock("../../src/modules/auth/auth.repository", () => ({
  authRepository: {
    findAuthContextById: mocks.findAuthContextById,
  },
}));
vi.mock("../../src/lib/prisma", () => ({
  prisma: { organizationMember: { findFirst: mocks.findMembership } },
}));
vi.mock("../../src/middleware/organization.middleware", () => ({
  requireDefaultOrganizationMember: (_req: unknown, _res: unknown, next: () => void) => next(),
}));
vi.mock("../../src/middleware/organization.middleware", () => ({
  requireDefaultOrganizationMember: (_req: unknown, _res: unknown, next: () => void) => next(),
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
    findActiveAssigneeById: mocks.findActiveAssigneeById,
    findActiveAssignees: mocks.findActiveAssignees,
    assignUser: mocks.assignUser,
    findAssignmentHistory: mocks.findAssignmentHistory,
    findOrganizationBySlug: mocks.findOrganizationBySlug,
  },
}));

let app: Express;

const operator = {
  id: "operator-001",
  email: "operator@laaggo.com",
  role: "OPERATOR",
  dataScope: "ASSIGNED" as const,
  organizationId: "org-001",
  permissions: ["inquiry:read", "inquiry:update"],
};

const admin = {
  id: "admin-001",
  email: "admin@laaggo.com",
  role: "ADMIN",
  dataScope: "ALL" as const,
  organizationId: "org-001",
  permissions: [
    "inquiry:read",
    "inquiry:update",
    "inquiry:assign",
  ],
};

const manager = {
  id: "manager-001",
  email: "manager@laaggo.com",
  role: "MANAGER",
  dataScope: "ALL" as const,
  organizationId: "org-001",
  permissions: [
    "inquiry:read",
    "inquiry:update",
    "inquiry:assign",
  ],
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
    mocks.findMembership.mockResolvedValue({ Organization: { id: "org-001", name: "CJ Cebu Adventures" } });
    mocks.findOrganizationBySlug.mockResolvedValue({ id: "org-001", slug: "cj-cebu-adventures", status: "ACTIVE" });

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

    mocks.findActiveAssigneeById.mockResolvedValue({
      id: "operator-002",
      name: "Test Operator",
      email: "operator2@laaggo.com",
      status: "ACTIVE",
      Role: { code: "OPERATOR" },
    });

    mocks.assignUser.mockImplementation(
      async (inquiryId: string, userId: string, assignedById: string) => ({
        ...inquiry,
        id: inquiryId,
        assignedUserId: userId,
      }),
    );

    mocks.findAssignmentHistory.mockResolvedValue([
      {
        id: "assignment-001",
        inquiryId: inquiry.id,
        assignedUserId: "operator-002",
        assignedById: manager.id,
        assignedAt: new Date("2026-12-01T10:00:00.000Z"),
        AssignedUser: {
          id: "operator-002",
          name: "Test Operator",
          email: "operator2@laaggo.com",
        },
        AssignedBy: {
          id: manager.id,
          name: "Test Manager",
          email: manager.email,
        },
      },
    ]);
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
          organizationId: "org-001",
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
          organizationId: "org-001",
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
          organizationId: "org-001",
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
          organizationId: "org-001",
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
          organizationId: "org-001",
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
          organizationId: "org-001",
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
          assignedOrganizationId: "org-001",
        },
        {
          userId: operator.id,
          dataScope: "ASSIGNED",
          organizationId: "org-001",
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
          assignedOrganizationId: "org-001",
        },
        {
          userId: admin.id,
          dataScope: "ALL",
          organizationId: "org-001",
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
          assignedOrganizationId: "org-001",
        },
        {
          userId: manager.id,
          dataScope: "ALL",
          organizationId: "org-001",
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
          organizationId: "org-001",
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

  describe("POST /inquiries/:id/assign", () => {
    it("allows Admin to assign an inquiry to their own account", async () => {
      mocks.findActiveAssigneeById.mockResolvedValue({
        id: admin.id,
        name: "Admin",
        email: admin.email,
        status: "ACTIVE",
        Role: { code: "ADMIN" },
      });
      const response = await request(app)
        .post("/inquiries/inquiry-001/assign")
        .set("Authorization", `Bearer ${createToken(admin)}`)
        .send({ assignedUserId: admin.id });

      expect(response.status).toBe(200);
      expect(mocks.findActiveAssigneeById).toHaveBeenCalledWith(admin.id, "org-001");
      expect(mocks.assignUser).toHaveBeenCalledWith(
        "inquiry-001",
        admin.id,
        admin.id,
        { userId: admin.id, dataScope: "ALL", organizationId: "org-001" },
      );
    });

    it("should allow Admin to assign an inquiry", async () => {
      const response = await request(app)
        .post("/inquiries/inquiry-001/assign")
        .set("Authorization", `Bearer ${createToken(admin)}`)
        .send({
          assignedUserId: "operator-002",
        });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(response.body.message).toBe("Inquiry assigned successfully");

      expect(mocks.findActiveAssigneeById).toHaveBeenCalledWith(
        "operator-002",
        "org-001",
      );

      expect(mocks.assignUser).toHaveBeenCalledWith(
        "inquiry-001",
        "operator-002",
        admin.id,
        { userId: admin.id, dataScope: "ALL", organizationId: "org-001" },
      );
    });

    it("should allow Manager to assign an inquiry", async () => {
      const response = await request(app)
        .post("/inquiries/inquiry-001/assign")
        .set("Authorization", `Bearer ${createToken(manager)}`)
        .send({
          assignedUserId: "operator-002",
        });

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
    });

    it("should reject Operator assignment with 403", async () => {
      const response = await request(app)
        .post("/inquiries/inquiry-001/assign")
        .set("Authorization", `Bearer ${createToken(operator)}`)
        .send({
          assignedUserId: "operator-002",
        });

      expect(response.status).toBe(403);
      expect(mocks.assignUser).not.toHaveBeenCalled();
    });

    it("should reject unauthenticated assignment with 401", async () => {
      const response = await request(app)
        .post("/inquiries/inquiry-001/assign")
        .send({
          assignedUserId: "operator-002",
        });

      expect(response.status).toBe(401);
      expect(mocks.assignUser).not.toHaveBeenCalled();
    });

    it("should reject invalid assignment payload with 400", async () => {
      const response = await request(app)
        .post("/inquiries/inquiry-001/assign")
        .set("Authorization", `Bearer ${createToken(admin)}`)
        .send({
          assignedUserId: "",
        });

      expect(response.status).toBe(400);
      expect(response.body.success).toBe(false);
      expect(mocks.assignUser).not.toHaveBeenCalled();
    });

    it("should return 404 when the inquiry does not exist", async () => {
      mocks.findById.mockResolvedValue(null);

      const response = await request(app)
        .post("/inquiries/missing-inquiry/assign")
        .set("Authorization", `Bearer ${createToken(admin)}`)
        .send({
          assignedUserId: "operator-002",
        });

      expect(response.status).toBe(404);
      expect(response.body.success).toBe(false);
      expect(mocks.assignUser).not.toHaveBeenCalled();
    });

    it("should reject assignment to an inactive or non-Operator user", async () => {
      mocks.findActiveAssigneeById.mockResolvedValue(null);

      const response = await request(app)
        .post("/inquiries/inquiry-001/assign")
        .set("Authorization", `Bearer ${createToken(admin)}`)
        .send({
          assignedUserId: "invalid-user",
        });

      expect(response.status).toBe(400);
      expect(response.body.success).toBe(false);
      expect(mocks.assignUser).not.toHaveBeenCalled();
    });
  });

  describe("GET /inquiries/:id/assignments", () => {
    it("should allow Admin to view assignment history", async () => {
      const response = await request(app)
        .get("/inquiries/inquiry-001/assignments")
        .set("Authorization", `Bearer ${createToken(admin)}`);

      expect(response.status).toBe(200);
      expect(response.body.success).toBe(true);
      expect(mocks.findAssignmentHistory).toHaveBeenCalledWith(
        "inquiry-001",
        {
          skip: 0,
          take: 20,
        },
      );
    });

    it("should allow Manager to view assignment history", async () => {
      const response = await request(app)
        .get("/inquiries/inquiry-001/assignments")
        .set("Authorization", `Bearer ${createToken(manager)}`);

      expect(response.status).toBe(200);
    });

    it("should allow Operator to view assigned inquiry history", async () => {
      const response = await request(app)
        .get("/inquiries/inquiry-001/assignments")
        .set("Authorization", `Bearer ${createToken(operator)}`);

      expect(response.status).toBe(200);
    });

    it("should reject Operator viewing another user's history", async () => {
      mocks.findById.mockResolvedValue(null);

      const response = await request(app)
        .get("/inquiries/inquiry-002/assignments")
        .set("Authorization", `Bearer ${createToken(operator)}`);

      expect(response.status).toBe(404);
      expect(mocks.findAssignmentHistory).not.toHaveBeenCalled();
    });

    it("should reject unauthenticated requests", async () => {
      const response = await request(app)
        .get("/inquiries/inquiry-001/assignments");

      expect(response.status).toBe(401);
    });
  });

  describe("GET /inquiries/operators", () => {
    it("returns active Admins and Operators to an authorized Manager", async () => {
      mocks.findActiveAssignees.mockResolvedValue([
        { id: admin.id, name: "Admin", email: admin.email, Role: { code: "ADMIN" } },
        { id: "operator-001", name: "Operator", email: "operator@laaggo.com", Role: { code: "OPERATOR" } },
      ]);
      const response = await request(app).get("/inquiries/operators").set("Authorization", `Bearer ${createToken(manager)}`);
      expect(response.status).toBe(200);
      expect(response.body.data.operators).toHaveLength(2);
      expect(response.body.data.operators.map((user: { Role: { code: string } }) => user.Role.code)).toEqual(["ADMIN", "OPERATOR"]);
      expect(mocks.findActiveAssignees).toHaveBeenCalledOnce();
    });

    it("denies users without inquiry:assign", async () => {
      const response = await request(app).get("/inquiries/operators").set("Authorization", `Bearer ${createToken(operator)}`);
      expect(response.status).toBe(403);
      expect(mocks.findActiveAssignees).not.toHaveBeenCalled();
    });
  });
});
