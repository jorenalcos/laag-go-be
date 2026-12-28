import { Router } from "express";

import { authenticate } from "../../middleware/auth.middleware";
import { requireAdmin } from "../../middleware/admin.middleware";
import { requirePermission } from "../../middleware/rbac.middleware";
import { managementController } from "./management.controller";

const router = Router();

router.get("/check", authenticate, requireAdmin, (_req, res) => {
  res.status(200).json({
    success: true,
    message: "Platform administrator access verified",
  });
});

router.get("/users", authenticate, requireAdmin, requirePermission("user:read"), managementController.listUsers);
router.get("/users/:id", authenticate, requireAdmin, requirePermission("user:read"), managementController.getUser);
router.post("/users", authenticate, requireAdmin, requirePermission("user:manage"), managementController.createUser);
router.patch("/users/:id", authenticate, requireAdmin, requirePermission("user:manage"), managementController.updateUser);
router.patch("/users/:id/status", authenticate, requireAdmin, requirePermission("user:manage"), managementController.updateStatus);
router.patch("/users/:id/role", authenticate, requireAdmin, requirePermission("user:manage"), managementController.assignRole);

router.get("/roles", authenticate, requireAdmin, requirePermission("role:read"), managementController.listRoles);
router.get("/roles/:id", authenticate, requireAdmin, requirePermission("role:read"), managementController.getRole);
router.get("/permissions", authenticate, requireAdmin, requirePermission("role:read"), managementController.listPermissions);

export default router;
