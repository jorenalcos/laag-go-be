import type {
  NextFunction,
  Request,
  Response,
  RequestHandler,
} from "express";

import type { AuthRequest } from "./auth.middleware";

/**
 * Require every specified permission.
 *
 * Example:
 * router.post("/", authenticate, requirePermission("tour:create"), handler);
 */
export const requirePermission = (
  ...requiredPermissions: string[]
): RequestHandler => {
  if (requiredPermissions.length === 0) {
    throw new Error(
      "requirePermission must receive at least one permission."
    );
  }

  return (
    req: Request,
    res: Response,
    next: NextFunction
  ) => {
    const authReq = req as AuthRequest;
    const user = authReq.user;

    if (!user) {
      return res.status(401).json({
        success: false,
        message: "Authentication required.",
      });
    }

    const userPermissions = new Set(user.permissions ?? []);

    const hasAllPermissions = requiredPermissions.every(
      (permission) => userPermissions.has(permission)
    );

    if (!hasAllPermissions) {
      return res.status(403).json({
        success: false,
        message: "You do not have permission to perform this action.",
      });
    }

    return next();
  };
};

/**
 * Require at least one of the specified permissions.
 *
 * Example:
 * router.get(
 *   "/reports",
 *   authenticate,
 *   requireAnyPermission("booking:read", "commission:read"),
 *   handler
 * );
 */
export const requireAnyPermission = (
  ...requiredPermissions: string[]
): RequestHandler => {
  if (requiredPermissions.length === 0) {
    throw new Error(
      "requireAnyPermission must receive at least one permission."
    );
  }

  return (
    req: Request,
    res: Response,
    next: NextFunction
  ) => {
    const authReq = req as AuthRequest;
    const user = authReq.user;

    if (!user) {
      return res.status(401).json({
        success: false,
        message: "Authentication required.",
      });
    }

    const userPermissions = new Set(user.permissions ?? []);

    const hasAnyPermission = requiredPermissions.some(
      (permission) => userPermissions.has(permission)
    );

    if (!hasAnyPermission) {
      return res.status(403).json({
        success: false,
        message: "You do not have permission to access this resource.",
      });
    }

    return next();
  };
};

/**
 * Restrict a route to specific system roles.
 *
 * Prefer requirePermission for normal feature authorization.
 * Use this only when access genuinely depends on the role itself.
 */
export const requireRole = (
  ...allowedRoles: string[]
): RequestHandler => {
  if (allowedRoles.length === 0) {
    throw new Error(
      "requireRole must receive at least one role."
    );
  }

  return (
    req: Request,
    res: Response,
    next: NextFunction
  ) => {
    const authReq = req as AuthRequest;
    const user = authReq.user;

    if (!user) {
      return res.status(401).json({
        success: false,
        message: "Authentication required.",
      });
    }

    if (!user.role || !allowedRoles.includes(user.role)) {
      return res.status(403).json({
        success: false,
        message: "Your role cannot perform this action.",
      });
    }

    return next();
  };
};
