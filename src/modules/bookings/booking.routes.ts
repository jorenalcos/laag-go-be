import { Router } from "express";

import { bookingController } from "./booking.controller";
import { authenticate } from "../../middleware/auth.middleware";
import { requirePermission } from "../../middleware/rbac.middleware";
import { requireDefaultOrganizationMember } from "../../middleware/organization.middleware";

const router = Router();

router.use(authenticate);
router.use(requireDefaultOrganizationMember);

router.post(
  "/",
  requirePermission("booking:create"),
  bookingController.create
);

router.get(
  "/",
  requirePermission("booking:read"),
  bookingController.list
);

router.get(
  "/:id",
  requirePermission("booking:read"),
  bookingController.getById
);

router.get("/:id/payments", requirePermission("booking:payment:read"), bookingController.getPayments);
router.post("/:id/payments", requirePermission("booking:payment:record"), bookingController.recordPayment);

router.patch(
  "/:id",
  requirePermission("booking:update"),
  bookingController.update
);

router.patch(
  "/:id/status",
  requirePermission("booking:update"),
  bookingController.changeStatus
);

export default router;
