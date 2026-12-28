import type { NextFunction, Response } from "express";
import type { AuthRequest } from "../../middleware/auth.middleware";
import { managementService, ManagementError } from "./management.service";
import { assignUserRoleSchema, createUserSchema, listUsersSchema, updateUserSchema, updateUserStatusSchema, userIdParamsSchema } from "./management.validation";

function handle(error: unknown, next: NextFunction, res: Response) {
  if (error instanceof ManagementError) return res.status(error.statusCode).json({ success: false, message: error.message });
  return next(error);
}

export const managementController = {
  async listUsers(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const parsed = listUsersSchema.safeParse(req.query);
      if (!parsed.success) return res.status(400).json({ success: false, message: "Invalid query parameters", errors: parsed.error.flatten() });
      return res.status(200).json({ success: true, data: await managementService.listUsers(parsed.data) });
    } catch (error) { return handle(error, next, res); }
  },
  async getUser(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const parsed = userIdParamsSchema.safeParse(req.params);
      if (!parsed.success) return res.status(400).json({ success: false, message: "Invalid user ID" });
      return res.status(200).json({ success: true, data: { user: await managementService.getUser(parsed.data.id) } });
    } catch (error) { return handle(error, next, res); }
  },
  async createUser(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const parsed = createUserSchema.safeParse(req.body);
      if (!parsed.success) return res.status(400).json({ success: false, message: "Validation failed", errors: parsed.error.flatten() });
      const user = await managementService.createUser(parsed.data);
      return res.status(201).json({ success: true, message: "User created successfully", data: { user } });
    } catch (error) { return handle(error, next, res); }
  },
  async updateUser(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const params = userIdParamsSchema.safeParse(req.params);
      const body = updateUserSchema.safeParse(req.body);
      if (!params.success || !body.success) return res.status(400).json({ success: false, message: "Validation failed" });
      const user = await managementService.updateUser(params.data.id, body.data);
      return res.status(200).json({ success: true, message: "User updated successfully", data: { user } });
    } catch (error) { return handle(error, next, res); }
  },
  async updateStatus(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const params = userIdParamsSchema.safeParse(req.params);
      const body = updateUserStatusSchema.safeParse(req.body);
      if (!params.success || !body.success) return res.status(400).json({ success: false, message: "Validation failed" });
      if (!req.user) return res.status(401).json({ success: false, message: "Authentication required" });
      const user = await managementService.updateStatus(params.data.id, body.data.status, req.user.id);
      return res.status(200).json({ success: true, message: "User status updated successfully", data: { user } });
    } catch (error) { return handle(error, next, res); }
  },
  async assignRole(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const params = userIdParamsSchema.safeParse(req.params);
      const body = assignUserRoleSchema.safeParse(req.body);
      if (!params.success || !body.success) return res.status(400).json({ success: false, message: "Validation failed" });
      if (!req.user) return res.status(401).json({ success: false, message: "Authentication required" });
      const user = await managementService.assignRole(params.data.id, body.data.roleId, req.user.id);
      return res.status(200).json({ success: true, message: "System role assigned successfully", data: { user } });
    } catch (error) { return handle(error, next, res); }
  },
  async listRoles(_req: AuthRequest, res: Response, next: NextFunction) {
    try { return res.status(200).json({ success: true, data: { roles: await managementService.listRoles() } }); }
    catch (error) { return next(error); }
  },
  async getRole(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const parsed = userIdParamsSchema.safeParse({ id: req.params.id });
      if (!parsed.success) return res.status(400).json({ success: false, message: "Invalid role ID" });
      return res.status(200).json({ success: true, data: { role: await managementService.getRole(parsed.data.id) } });
    } catch (error) { return handle(error, next, res); }
  },
  async listPermissions(_req: AuthRequest, res: Response, next: NextFunction) {
    try { return res.status(200).json({ success: true, data: { permissions: await managementService.listPermissions() } }); }
    catch (error) { return next(error); }
  },
};
