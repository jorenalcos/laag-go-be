import { beforeEach, describe, expect, it, vi } from "vitest";
import request from "supertest";

const { getOrCreateTravelerRole, createTraveler } = vi.hoisted(() => ({
  getOrCreateTravelerRole: vi.fn(),
  createTraveler: vi.fn(),
}));

vi.mock("../../src/modules/auth/auth.repository", () => ({
  authRepository: {
    getOrCreateTravelerRole,
    createTraveler,
    findByEmail: vi.fn(),
    findById: vi.fn(),
  },
}));

import app from "../../src/app";

const travelerRole = {
  id: "role-traveler",
  dataScope: "ASSIGNED",
  RolePermission: [],
};

describe("POST /api/v1/auth/register", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getOrCreateTravelerRole.mockResolvedValue(travelerRole);
    createTraveler.mockImplementation(async (data: {
      id: string;
      name: string;
      email: string;
      updatedAt: Date;
    }) => ({
      id: data.id,
      name: data.name,
      email: data.email,
      phone: null,
      status: "ACTIVE",
      createdAt: new Date(),
      updatedAt: data.updatedAt,
      Role: {
        code: "TRAVELER",
        name: "Traveler",
        dataScope: "ASSIGNED",
        RolePermission: [],
      },
    }));
  });

  it("creates a permissionless traveler account and returns no credentials", async () => {
    const response = await request(app)
      .post("/api/v1/auth/register")
      .send({
        name: "Traveler User",
        email: " TRAVELER@example.com ",
        password: "LongSecurePassword123",
        acceptedTerms: true,
      });

    expect(response.status).toBe(201);
    expect(response.body.data.user).toMatchObject({
      name: "Traveler User",
      email: "traveler@example.com",
      status: "ACTIVE",
      role: { code: "TRAVELER", dataScope: "ASSIGNED" },
      permissions: [],
      organization: null,
    });
    expect(response.body.data.user).not.toHaveProperty("passwordHash");
    expect(response.body.data).not.toHaveProperty("accessToken");
    expect(createTraveler).toHaveBeenCalledWith(expect.objectContaining({
      email: "traveler@example.com",
      roleId: "role-traveler",
    }));
  });

  it("rejects duplicate email addresses", async () => {
    createTraveler.mockRejectedValue({ code: "P2002" });

    const response = await request(app)
      .post("/api/v1/auth/register")
      .send({
        name: "Traveler User",
        email: "traveler@example.com",
        password: "LongSecurePassword123",
        acceptedTerms: true,
      });

    expect(response.status).toBe(409);
    expect(response.body.message).toBe("A user with this email already exists");
  });

  it.each([
    ["unaccepted terms", { acceptedTerms: false }],
    ["privileged role selection", { roleId: "admin-role" }],
    ["client-supplied permissions", { permissions: ["user:manage"] }],
  ])("rejects %s", async (_description, extraFields) => {
    const response = await request(app)
      .post("/api/v1/auth/register")
      .send({
        name: "Traveler User",
        email: "traveler@example.com",
        password: "LongSecurePassword123",
        acceptedTerms: true,
        ...extraFields,
      });

    expect(response.status).toBe(400);
    expect(createTraveler).not.toHaveBeenCalled();
  });

  it("does not create accounts if the configured traveler role is unsafe", async () => {
    getOrCreateTravelerRole.mockResolvedValue({
      ...travelerRole,
      RolePermission: [{ Permission: { code: "user:manage" } }],
    });

    const response = await request(app)
      .post("/api/v1/auth/register")
      .send({
        name: "Traveler User",
        email: "traveler@example.com",
        password: "LongSecurePassword123",
        acceptedTerms: true,
      });

    expect(response.status).toBe(503);
    expect(createTraveler).not.toHaveBeenCalled();
  });
});
