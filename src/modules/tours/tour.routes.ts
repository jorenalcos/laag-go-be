import { Router } from "express";

import { authenticate } from "../../middleware/auth.middleware";
import type { AuthRequest } from "../../middleware/auth.middleware";
import { requirePermission } from "../../middleware/rbac.middleware";
import { requireDefaultOrganizationMember } from "../../middleware/organization.middleware";
import type { RequestHandler } from "express";
import { tourController } from "./tour.controller";

const router = Router();

router.use(authenticate);
router.use(requireDefaultOrganizationMember);

// Tours have no per-user assignment relation. ASSIGNED users cannot be given
// a meaningful record scope here, so deny these organization-wide queries.
const requireAllDataScope: RequestHandler = (req, res, next) => {
  const user = (req as AuthRequest).user;
  if (!user) return res.status(401).json({ success: false, message: "Authentication required." });
  if (user.dataScope !== "ALL") return res.status(403).json({ success: false, message: "You do not have access to this tour." });
  return next();
};

router.use(requireAllDataScope);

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
  "/:id/destinations",
  requirePermission("tour:update"),
  tourController.setDestinations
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
