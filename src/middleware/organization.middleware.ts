import type { NextFunction, Request, Response, RequestHandler } from "express";
import type { AuthRequest } from "./auth.middleware";

export const requireDefaultOrganizationMember: RequestHandler = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  const user = (req as AuthRequest).user;
  if (!user) {
    return res.status(401).json({ success: false, message: "Authentication required." });
  }

  try {
    if (!user.organizationId) {
      return res.status(403).json({ success: false, message: "Organization membership required." });
    }
    return next();
  } catch (error) { return next(error); }
};
