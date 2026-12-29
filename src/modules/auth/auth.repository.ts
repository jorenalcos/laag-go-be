import { prisma } from "../../lib/prisma";

export const authRepository = {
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
