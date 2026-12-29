import { Router } from "express";

import { inquiryController } from "./inquiry.controller";
import { authenticate } from "../../middleware/auth.middleware";
import { requirePermission } from "../../middleware/rbac.middleware";
import { requireDefaultOrganizationMember } from "../../middleware/organization.middleware";

// Public guest inquiry submission
export const publicInquiryRoutes = Router();

publicInquiryRoutes.post("/", inquiryController.create);

// Protected inquiry management
export const inquiryRoutes = Router();

inquiryRoutes.use(authenticate);
inquiryRoutes.use(requireDefaultOrganizationMember);

inquiryRoutes.get(
  "/operators",
  requirePermission("inquiry:assign"),
  inquiryController.listAssignableUsers,
);

inquiryRoutes.get(
  "/",
  requirePermission("inquiry:read"),
  inquiryController.list
);

inquiryRoutes.get(
  "/:id",
  requirePermission("inquiry:read"),
  inquiryController.getById
);

inquiryRoutes.patch(
  "/:id",
  requirePermission("inquiry:update"),
  inquiryController.update
);

inquiryRoutes.post(
  "/:id/assign",
  requirePermission("inquiry:assign"),
  inquiryController.assign
);

inquiryRoutes.get(
  "/:id/assignments",
  requirePermission("inquiry:read"),
  inquiryController.getAssignmentHistory,
);
