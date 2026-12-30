import { Router } from "express";
import { authenticate } from "../../middleware/auth.middleware";
import { requirePermission } from "../../middleware/rbac.middleware";
import { destinationController } from "./destination.controller";

const router = Router();
router.get("/", authenticate, requirePermission("destination:read"), destinationController.listAdmin);
router.post("/", authenticate, requirePermission("destination:manage"), destinationController.create);
router.patch("/:id", authenticate, requirePermission("destination:manage"), destinationController.update);
router.patch("/:id/status", authenticate, requirePermission("destination:manage"), destinationController.setStatus);
export default router;
