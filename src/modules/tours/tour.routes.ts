import { Router } from "express";

import { authenticate } from "../../middleware/auth.middleware";
import { requirePermission } from "../../middleware/rbac.middleware";
import { tourController } from "./tour.controller";

const router = Router();

router.use(authenticate);

router.post(
  "/",
  requirePermission("tour:create"),
  tourController.create
);

router.get(
  "/",
  requirePermission("tour:read"),
  tourController.list
);

router.get(
  "/:id",
  requirePermission("tour:read"),
  tourController.getById
);

router.patch(
  "/:id",
  requirePermission("tour:update"),
  tourController.update
);

router.patch(
  "/:id/status",
  requirePermission("tour:update"),
  tourController.updateStatus
);

router.delete(
  "/:id",
  requirePermission("tour:archive"),
  tourController.archive
);

export default router;
