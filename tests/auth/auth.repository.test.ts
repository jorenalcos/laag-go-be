import { beforeEach, describe, expect, it, vi } from "vitest";

const { mockFindUnique, mockRoleUpsert, mockUserCreate } = vi.hoisted(() => ({
  mockFindUnique: vi.fn(),
  mockRoleUpsert: vi.fn(),
  mockUserCreate: vi.fn(),
}));

vi.mock("../../src/lib/prisma", () => ({
  prisma: {
    user: {
      findUnique: mockFindUnique,
      create: mockUserCreate,
    },
    role: {
      upsert: mockRoleUpsert,
    },
  },
}));

import { authRepository } from "../../src/modules/auth/auth.repository";

describe("Auth Repository", () => {
  beforeEach(() => {
    mockFindUnique.mockReset();
    mockRoleUpsert.mockReset();
    mockUserCreate.mockReset();
  });

  describe("traveler registration", () => {
    it("ensures only the fixed permissionless traveler role", async () => {
      mockRoleUpsert.mockResolvedValue({ id: "traveler-role", dataScope: "ASSIGNED", RolePermission: [] });

      const result = await authRepository.getOrCreateTravelerRole();

      expect(mockRoleUpsert).toHaveBeenCalledWith({
        where: { code: "TRAVELER" },
        update: {},
        create: expect.objectContaining({
          code: "TRAVELER",
          name: "Traveler",
          dataScope: "ASSIGNED",
          isSystem: true,
        }),
        select: {
          id: true,
          dataScope: true,
          RolePermission: {
            select: {
              Permission: { select: { code: true } },
            },
          },
        },
      });
      expect(result).toEqual({ id: "traveler-role", dataScope: "ASSIGNED", RolePermission: [] });
    });

    it("creates traveler accounts with a safe profile selection", async () => {
      const data = {
        id: "traveler-001",
        name: "Traveler",
        email: "traveler@example.com",
        passwordHash: "secret",
        roleId: "traveler-role",
        updatedAt: new Date(),
      };
      mockUserCreate.mockResolvedValue({ id: data.id });

      await authRepository.createTraveler(data);

      expect(mockUserCreate).toHaveBeenCalledWith(expect.objectContaining({
        data: { ...data, status: "ACTIVE" },
        select: expect.objectContaining({
          id: true,
          name: true,
          email: true,
          Role: expect.any(Object),
        }),
      }));
      expect(mockUserCreate.mock.calls[0][0].select).not.toHaveProperty("passwordHash");
    });
  });

  describe("findByEmail", () => {
    it("should find a user by email including role permissions", async () => {
      const mockUser = {
        id: "user-001",
        email: "test@laaggo.com",
        passwordHash: "hashed-password",
        status: "ACTIVE",
        Role: {
          code: "ADMIN",
          RolePermission: [
            {
              Permission: {
                code: "tour:create",
              },
            },
          ],
        },
      };

      mockFindUnique.mockResolvedValue(mockUser);

      const result = await authRepository.findByEmail(
        "test@laaggo.com"
      );

      expect(mockFindUnique).toHaveBeenCalledWith({
        where: {
          email: "test@laaggo.com",
        },
        include: {
          Role: {
            include: {
              RolePermission: {
                include: {
                  Permission: true,
                },
              },
            },
          },
          OrganizationMember: { include: { Organization: true } },
        },
      });

      expect(result).toEqual(mockUser);
    });

    it("should return null when the user does not exist", async () => {
      mockFindUnique.mockResolvedValue(null);

      const result = await authRepository.findByEmail(
        "unknown@laaggo.com"
      );

      expect(result).toBeNull();
    });
  });

  describe("findById", () => {
    it("should find a user by ID with profile and RBAC fields", async () => {
      const mockUser = {
        id: "user-001",
        name: "Test User",
        email: "test@laaggo.com",
        phone: "09123456789",
        status: "ACTIVE",
        createdAt: new Date(),
        updatedAt: new Date(),
        Role: {
          code: "ADMIN",
          name: "Administrator",
          dataScope: "ALL",
          RolePermission: [
            {
              Permission: {
                code: "tour:create",
              },
            },
          ],
        },
      };

      mockFindUnique.mockResolvedValue(mockUser);

      const result = await authRepository.findById("user-001");

      expect(mockFindUnique).toHaveBeenCalledWith({
        where: {
          id: "user-001",
        },
        select: {
          id: true,
          name: true,
          email: true,
          phone: true,
          status: true,
          createdAt: true,
          updatedAt: true,
          Role: {
            select: {
              code: true,
              name: true,
              dataScope: true,
              RolePermission: {
                select: {
                  Permission: {
                    select: {
                      code: true,
                    },
                  },
                },
              },
            },
          },
          OrganizationMember: { include: { Organization: true } },
        },
      });

      expect(result).toEqual(mockUser);
    });

    it("should return null when the user ID does not exist", async () => {
      mockFindUnique.mockResolvedValue(null);

      const result = await authRepository.findById("unknown-user");

      expect(result).toBeNull();
    });
  });

  describe("findAuthContextById", () => {
    it("should find authentication context with role and permissions", async () => {
      const mockUser = {
        id: "user-001",
        email: "test@laaggo.com",
        status: "ACTIVE",
        Role: {
          code: "ADMIN",
          dataScope: "ALL",
          RolePermission: [
            {
              Permission: {
                code: "tour:create",
              },
            },
            {
              Permission: {
                code: "tour:read",
              },
            },
          ],
        },
      };

      mockFindUnique.mockResolvedValue(mockUser);

      const result = await authRepository.findAuthContextById(
        "user-001"
      );

      expect(mockFindUnique).toHaveBeenCalledWith({
        where: {
          id: "user-001",
        },
        select: {
          id: true,
          email: true,
          status: true,
          Role: {
            select: {
              code: true,
              dataScope: true,
              RolePermission: {
                select: {
                  Permission: {
                    select: {
                      code: true,
                    },
                  },
                },
              },
            },
          },
        },
      });

      expect(result).toEqual(mockUser);
    });

    it("should return null when the authentication user does not exist", async () => {
      mockFindUnique.mockResolvedValue(null);

      const result = await authRepository.findAuthContextById(
        "unknown-user"
      );

      expect(result).toBeNull();
    });
  });
});
