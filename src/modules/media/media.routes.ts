
import { Router } from "express";

import { authenticate } from "../../middleware/auth.middleware";
import { requirePermission } from "../../middleware/rbac.middleware";
import { upload } from "../../middleware/upload.middleware";
import { mediaController } from "./media.controller";
import type { AuthRequest } from "../../middleware/auth.middleware";
import type { RequestHandler } from "express";
import { requireDefaultOrganizationMember } from "../../middleware/organization.middleware";

const requireTourDataScope: RequestHandler = (req, res, next) => {
  const user = (req as AuthRequest).user;
  if (!user) return res.status(401).json({ success: false, message: "Authentication required." });
  if (user.dataScope !== "ALL") return res.status(403).json({ success: false, message: "You do not have access to this tour." });
  return next();
};

const router = Router();

router.post(
  "/upload",
  authenticate,
  requireDefaultOrganizationMember,
  requirePermission("tour:update"),
  upload.single("image"),
  mediaController.upload,
);

router.post(
  "/destinations/upload",
  authenticate,
  requirePermission("destination:manage"),
  upload.single("image"),
  (req, res, next) => mediaController.upload(req, res, next, "laaggo/destinations"),
);

router.get("/tours/:tourId", authenticate, requireDefaultOrganizationMember, requirePermission("tour:read"), requireTourDataScope, mediaController.listTour);
router.post("/tours/:tourId", authenticate, requireDefaultOrganizationMember, requirePermission("tour:update"), requireTourDataScope, mediaController.associate);
router.put("/tours/:tourId/order", authenticate, requireDefaultOrganizationMember, requirePermission("tour:update"), requireTourDataScope, mediaController.reorder);
router.delete("/tours/:tourId/:mediaId", authenticate, requireDefaultOrganizationMember, requirePermission("tour:update"), requireTourDataScope, mediaController.remove);

export default router;
