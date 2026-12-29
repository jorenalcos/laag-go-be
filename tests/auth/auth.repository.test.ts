import { beforeEach, describe, expect, it, vi } from "vitest";

const { mockFindUnique } = vi.hoisted(() => ({
  mockFindUnique: vi.fn(),
}));

vi.mock("../../src/lib/prisma", () => ({
  prisma: {
    user: {
      findUnique: mockFindUnique,
    },
  },
}));

import { authRepository } from "../../src/modules/auth/auth.repository";

describe("Auth Repository", () => {
  beforeEach(() => {
    mockFindUnique.mockReset();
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
