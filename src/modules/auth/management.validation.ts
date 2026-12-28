import { z } from "zod";

const userStatus = z.enum(["ACTIVE", "INACTIVE", "SUSPENDED"]);

export const userIdParamsSchema = z.object({ id: z.string().trim().min(1) });
export const listUsersSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
  search: z.string().trim().max(200).optional(),
  status: userStatus.optional(),
});
export const createUserSchema = z.object({
  name: z.string().trim().min(1).max(120),
  email: z.string().trim().email().max(254),
  password: z.string().min(12).max(128),
  phone: z.string().trim().max(40).nullable().optional(),
  roleId: z.string().trim().min(1).nullable().optional(),
});
export const updateUserSchema = z.object({
  name: z.string().trim().min(1).max(120).optional(),
  email: z.string().trim().email().max(254).optional(),
  phone: z.string().trim().max(40).nullable().optional(),
}).refine((value) => Object.keys(value).length > 0, "At least one field is required");
export const updateUserStatusSchema = z.object({ status: userStatus });
export const assignUserRoleSchema = z.object({ roleId: z.string().trim().min(1).nullable() });

export type ListUsersQuery = z.infer<typeof listUsersSchema>;
export type CreateUserInput = z.infer<typeof createUserSchema>;
export type UpdateUserInput = z.infer<typeof updateUserSchema>;
