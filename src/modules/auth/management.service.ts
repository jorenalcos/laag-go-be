import bcrypt from "bcryptjs";
import { randomUUID } from "node:crypto";
import { UserStatus } from "@prisma/client";
import { managementRepository } from "./management.repository";
import type { CreateUserInput, ListUsersQuery, UpdateUserInput } from "./management.validation";

const ADMIN_EMAILS = (process.env.ADMIN_EMAILS ?? "").split(",").map((email) => email.trim().toLowerCase()).filter(Boolean);

export class ManagementError extends Error {
  constructor(message: string, public statusCode: number) { super(message); this.name = "ManagementError"; }
}

type UserRecord = NonNullable<Awaited<ReturnType<typeof managementRepository.findUserById>>>;
function toUserDto(user: UserRecord) {
  const { Role, OrganizationMember, ...profile } = user;
  return { ...profile, systemRole: Role, organizationMemberships: OrganizationMember };
}

function isUniqueViolation(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === "P2002";
}

export const managementService = {
  async listUsers(query: ListUsersQuery) {
    const filters = { skip: (query.page - 1) * query.limit, take: query.limit, search: query.search, status: query.status as UserStatus | undefined };
    const [items, total] = await Promise.all([managementRepository.findUsers(filters), managementRepository.countUsers(filters)]);
    return { items: items.map(toUserDto), pagination: { page: query.page, limit: query.limit, total, totalPages: Math.ceil(total / query.limit) } };
  },
  async getUser(id: string) {
    const user = await managementRepository.findUserById(id);
    if (!user) throw new ManagementError("User not found", 404);
    return toUserDto(user);
  },
  async createUser(input: CreateUserInput) {
    const email = input.email.toLowerCase();
    if (await managementRepository.findUserByEmail(email)) throw new ManagementError("A user with this email already exists", 409);
    if (input.roleId && !(await managementRepository.findRole(input.roleId))) throw new ManagementError("System role not found", 404);
    const passwordHash = await bcrypt.hash(input.password, 12);
    try {
      const user = await managementRepository.createUser({
        id: randomUUID(), name: input.name, email, passwordHash, phone: input.phone ?? null,
        status: "ACTIVE", roleId: input.roleId ?? null, updatedAt: new Date(),
      });
      return toUserDto(user);
    } catch (error) {
      if (isUniqueViolation(error)) throw new ManagementError("A user with this email already exists", 409);
      throw error;
    }
  },
  async updateUser(id: string, input: UpdateUserInput) {
    const current = await this.getUser(id);
    const nextEmail = input.email?.toLowerCase();
    if (current.status === "ACTIVE" && ADMIN_EMAILS.includes(current.email.toLowerCase()) && nextEmail && !ADMIN_EMAILS.includes(nextEmail)) {
      const activeAdmins = await managementRepository.countActivePlatformAdmins(ADMIN_EMAILS);
      if (activeAdmins <= 1) throw new ManagementError("The last configured platform administrator cannot be removed from the allowlist", 409);
    }
    try {
      return toUserDto(await managementRepository.updateUser(id, { ...input, ...(nextEmail ? { email: nextEmail } : {}), updatedAt: new Date() }));
    } catch (error) {
      if (isUniqueViolation(error)) throw new ManagementError("A user with this email already exists", 409);
      throw error;
    }
  },
  async updateStatus(id: string, status: UserStatus, actorId: string) {
    const user = await this.getUser(id);
    if (id === actorId && status !== "ACTIVE") throw new ManagementError("You cannot deactivate your own account", 400);
    if (user.status === "ACTIVE" && status !== "ACTIVE" && ADMIN_EMAILS.includes(user.email.toLowerCase())) {
      const activeAdmins = await managementRepository.countActivePlatformAdmins(ADMIN_EMAILS);
      if (activeAdmins <= 1) throw new ManagementError("The last configured platform administrator cannot be deactivated", 409);
    }
    return toUserDto(await managementRepository.updateUser(id, { status, updatedAt: new Date() }));
  },
  async assignRole(id: string, roleId: string | null, actorId: string) {
    if (id === actorId) throw new ManagementError("You cannot change your own system role", 403);
    await this.getUser(id);
    if (roleId && !(await managementRepository.findRole(roleId))) throw new ManagementError("System role not found", 404);
    return toUserDto(await managementRepository.updateUser(id, { roleId, updatedAt: new Date() }));
  },
  async listRoles() {
    const roles = await managementRepository.listRoles();
    return roles.map(({ _count, ...role }) => ({ ...role, assignedUserCount: _count.User }));
  },
  async getRole(id: string) {
    const role = await managementRepository.findRoleById(id);
    if (!role) throw new ManagementError("System role not found", 404);
    const { RolePermission, _count, ...details } = role;
    return { ...details, assignedUserCount: _count.User, permissions: RolePermission.map((item) => item.Permission) };
  },
  listPermissions() { return managementRepository.listPermissions(); },
};
