import { prisma } from "../../lib/prisma";
import { randomUUID } from "crypto";

export const authRepository = {
  getOrCreateTravelerRole() {
    return prisma.role.upsert({
      where: { code: "TRAVELER" },
      update: {},
      create: {
        id: randomUUID(),
        code: "TRAVELER",
        name: "Traveler",
        description: "Public marketplace account without operational permissions.",
        dataScope: "ASSIGNED",
        isSystem: true,
        updatedAt: new Date(),
      },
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
  },

  createTraveler(data: {
    id: string;
    name: string;
    email: string;
    passwordHash: string;
    roleId: string;
    updatedAt: Date;
  }) {
    return prisma.user.create({
      data: { ...data, status: "ACTIVE" },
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
                Permission: { select: { code: true } },
              },
            },
          },
        },
      },
    });
  },

  findByEmail(email: string) {
    return prisma.user.findUnique({
      where: { email },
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
  },

  findById(id: string) {
    return prisma.user.findUnique({
      where: { id },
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
  },

  findAuthContextById(id: string) {
    return prisma.user.findUnique({
      where: { id },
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
  },
};
