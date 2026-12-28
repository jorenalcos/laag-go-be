import { Prisma, UserStatus } from "@prisma/client";
import { prisma } from "../../lib/prisma";

const userSelect = {
  id: true, name: true, email: true, phone: true, status: true,
  roleId: true, createdAt: true, updatedAt: true,
  Role: { select: { id: true, code: true, name: true, dataScope: true } },
  OrganizationMember: {
    select: {
      id: true, role: true, createdAt: true, updatedAt: true,
      Organization: { select: { id: true, name: true, slug: true, status: true } },
    },
    orderBy: { createdAt: "asc" as const },
  },
} satisfies Prisma.UserSelect;

export const managementRepository = {
  findUsers(filters: { skip: number; take: number; search?: string; status?: UserStatus }) {
    const where: Prisma.UserWhereInput = {
      ...(filters.status ? { status: filters.status } : {}),
      ...(filters.search ? { OR: [
        { name: { contains: filters.search, mode: "insensitive" } },
        { email: { contains: filters.search, mode: "insensitive" } },
      ] } : {}),
    };
    return prisma.user.findMany({ where, select: userSelect, skip: filters.skip, take: filters.take, orderBy: [{ createdAt: "desc" }, { id: "asc" }] });
  },
  countUsers(filters: { search?: string; status?: UserStatus }) {
    const where: Prisma.UserWhereInput = {
      ...(filters.status ? { status: filters.status } : {}),
      ...(filters.search ? { OR: [
        { name: { contains: filters.search, mode: "insensitive" } },
        { email: { contains: filters.search, mode: "insensitive" } },
      ] } : {}),
    };
    return prisma.user.count({ where });
  },
  findUserById(id: string) { return prisma.user.findUnique({ where: { id }, select: userSelect }); },
  findUserByEmail(email: string) { return prisma.user.findUnique({ where: { email }, select: { id: true } }); },
  createUser(data: Prisma.UserUncheckedCreateInput) { return prisma.user.create({ data, select: userSelect }); },
  updateUser(id: string, data: Prisma.UserUncheckedUpdateInput) { return prisma.user.update({ where: { id }, data, select: userSelect }); },
  async countActivePlatformAdmins(emails: string[]) {
    if (emails.length === 0) return 0;
    return prisma.user.count({ where: { status: "ACTIVE", email: { in: emails, mode: "insensitive" } } });
  },
  listRoles() {
    return prisma.role.findMany({
      orderBy: { code: "asc" },
      select: { id: true, code: true, name: true, description: true, dataScope: true, isSystem: true, createdAt: true, updatedAt: true, _count: { select: { User: true } } },
    });
  },
  findRoleById(id: string) {
    return prisma.role.findUnique({
      where: { id },
      select: { id: true, code: true, name: true, description: true, dataScope: true, isSystem: true, createdAt: true, updatedAt: true,
        RolePermission: { orderBy: { Permission: { code: "asc" } }, select: { Permission: { select: { id: true, code: true, name: true, description: true } } } },
        _count: { select: { User: true } },
      },
    });
  },
  listPermissions() {
    return prisma.permission.findMany({ orderBy: { code: "asc" }, select: { id: true, code: true, name: true, description: true, createdAt: true, updatedAt: true } });
  },
  findRole(id: string) { return prisma.role.findUnique({ where: { id }, select: { id: true, code: true } }); },
};
