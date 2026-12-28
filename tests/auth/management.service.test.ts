import { beforeEach, describe, expect, it, vi } from "vitest";
import bcrypt from "bcryptjs";

const { repo } = vi.hoisted(() => ({ repo: {
  findUsers: vi.fn(), countUsers: vi.fn(), findUserById: vi.fn(), findUserByEmail: vi.fn(),
  createUser: vi.fn(), updateUser: vi.fn(), countActivePlatformAdmins: vi.fn(),
  listRoles: vi.fn(), findRoleById: vi.fn(), listPermissions: vi.fn(), findRole: vi.fn(),
} }));
vi.mock("../../src/modules/auth/management.repository", () => ({ managementRepository: repo }));

import { ManagementError, managementService } from "../../src/modules/auth/management.service";

describe("management service", () => {
  beforeEach(() => vi.clearAllMocks());

  it("lists users with pagination and safe repository DTOs", async () => {
    repo.findUsers.mockResolvedValue([{ id: "u1", email: "user@example.com" }]);
    repo.countUsers.mockResolvedValue(1);
    const result = await managementService.listUsers({ page: 2, limit: 10, search: "user", status: "ACTIVE" });
    expect(repo.findUsers).toHaveBeenCalledWith({ skip: 10, take: 10, search: "user", status: "ACTIVE" });
    expect(result.pagination).toEqual({ page: 2, limit: 10, total: 1, totalPages: 1 });
  });

  it("returns a user detail and reports missing users", async () => {
    repo.findUserById.mockResolvedValue({ id: "u1", email: "user@example.com", OrganizationMember: [] });
    await expect(managementService.getUser("u1")).resolves.toMatchObject({ id: "u1" });
    repo.findUserById.mockResolvedValue(null);
    await expect(managementService.getUser("missing")).rejects.toMatchObject({ statusCode: 404 });
  });

  it("hashes a new user password and lowercases email", async () => {
    repo.findUserByEmail.mockResolvedValue(null);
    repo.findRole.mockResolvedValue({ id: "role-1" });
    repo.createUser.mockImplementation(async (data) => ({ ...data, passwordHash: data.passwordHash }));
    const user = await managementService.createUser({ name: "New User", email: "NEW@example.com", password: "long-safe-password", phone: null, roleId: "role-1" });
    expect(user.email).toBe("new@example.com");
    expect(user.passwordHash).not.toBe("long-safe-password");
    expect(await bcrypt.compare("long-safe-password", user.passwordHash)).toBe(true);
  });

  it("rejects duplicate email and unknown role during creation", async () => {
    repo.findUserByEmail.mockResolvedValue({ id: "existing" });
    await expect(managementService.createUser({ name: "A", email: "a@example.com", password: "long-safe-password" })).rejects.toMatchObject({ statusCode: 409 });
    repo.findUserByEmail.mockResolvedValue(null);
    repo.findRole.mockResolvedValue(null);
    await expect(managementService.createUser({ name: "A", email: "a@example.com", password: "long-safe-password", roleId: "missing" })).rejects.toMatchObject({ statusCode: 404 });
  });

  it("updates profile fields and normalizes email", async () => {
    repo.findUserById.mockResolvedValue({ id: "target", email: "old@example.com", status: "ACTIVE" });
    repo.updateUser.mockResolvedValue({ id: "target", email: "new@example.com", name: "Updated" });
    await managementService.updateUser("target", { name: "Updated", email: "NEW@example.com" });
    expect(repo.updateUser).toHaveBeenCalledWith("target", expect.objectContaining({ name: "Updated", email: "new@example.com" }));
  });

  it("does not allow an update to remove the only configured admin email", async () => {
    repo.findUserById.mockResolvedValue({ id: "admin-1", email: "admin@laaggo.com", status: "ACTIVE" });
    repo.countActivePlatformAdmins.mockResolvedValue(1);
    await expect(managementService.updateUser("admin-1", { email: "changed@example.com" })).rejects.toMatchObject({ statusCode: 409 });
    expect(repo.updateUser).not.toHaveBeenCalled();
  });

  it("protects self-deactivation and the last configured platform admin", async () => {
    repo.findUserById.mockResolvedValue({ id: "admin-1", email: "admin@laaggo.com", status: "ACTIVE" });
    repo.countActivePlatformAdmins.mockResolvedValue(1);
    await expect(managementService.updateStatus("admin-1", "INACTIVE", "admin-1")).rejects.toMatchObject({ statusCode: 400 });
    await expect(managementService.updateStatus("admin-1", "INACTIVE", "another-admin")).rejects.toMatchObject({ statusCode: 409 });
    expect(repo.countActivePlatformAdmins).toHaveBeenCalled();
  });

  it("prevents self role changes and rejects unknown roles", async () => {
    await expect(managementService.assignRole("same-user", "role-2", "same-user")).rejects.toBeInstanceOf(ManagementError);
    repo.findUserById.mockResolvedValue({ id: "target", status: "ACTIVE" });
    repo.findRole.mockResolvedValue(null);
    await expect(managementService.assignRole("target", "missing", "admin")).rejects.toMatchObject({ statusCode: 404 });
  });

  it("assigns an existing system role to another user", async () => {
    repo.findUserById.mockResolvedValue({ id: "target", status: "ACTIVE" });
    repo.findRole.mockResolvedValue({ id: "role-1", code: "MANAGER" });
    repo.updateUser.mockResolvedValue({ id: "target", roleId: "role-1" });
    await expect(managementService.assignRole("target", "role-1", "admin")).resolves.toMatchObject({ roleId: "role-1" });
  });
});
