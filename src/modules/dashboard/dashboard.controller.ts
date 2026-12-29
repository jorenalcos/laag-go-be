import type {
  NextFunction,
  Response,
} from "express";

import { dashboardService } from "./dashboard.service";
import type { AuthRequest } from "../../middleware/auth.middleware";

export const dashboardController = {
  async getSummary(
    req: AuthRequest,
    res: Response,
    next: NextFunction,
  ) {
    try {
      if (!req.user?.organizationId) return res.status(403).json({ success: false, message: "Organization membership required." });
      const summary = await dashboardService.getSummary(req.user.organizationId);

      return res.status(200).json({
        success: true,
        message: "Dashboard summary retrieved successfully",
        data: summary,
      });
    } catch (error) {
      return next(error);
    }
  },
};
