import type {
  NextFunction,
  Request,
  Response,
} from "express";

import jwt, { type JwtPayload } from "jsonwebtoken";

import { authRepository } from "../modules/auth/auth.repository";

const JWT_SECRET = process.env.JWT_SECRET;

export interface AuthRequest extends Request {
  user?: {
    id: string;
    email: string;
    role: string | null;
    permissions: string[];
    dataScope: "ALL" | "ASSIGNED";
  };
}

export async function authenticate(
  req: AuthRequest,
  res: Response,
  next: NextFunction
) {
  if (!JWT_SECRET) {
    return res.status(500).json({
      success: false,
      message: "Authentication configuration error",
    });
  }

  const authorization = req.headers.authorization;

  if (!authorization?.startsWith("Bearer ")) {
    return res.status(401).json({
      success: false,
      message: "Authentication required",
    });
  }

  const token = authorization.slice(7);

  let payload: JwtPayload;

  try {
    const decoded = jwt.verify(token, JWT_SECRET);

    if (
      typeof decoded === "string" ||
      typeof decoded.sub !== "string" ||
      typeof decoded.email !== "string"
    ) {
      return res.status(401).json({
        success: false,
        message: "Invalid authentication token",
      });
    }

    payload = decoded;
  } catch {
    return res.status(401).json({
      success: false,
      message: "Invalid or expired authentication token",
    });
  }

  try {
    const user = await authRepository.findAuthContextById(
      payload.sub as string
    );

    if (!user || user.status !== "ACTIVE") {
      return res.status(401).json({
        success: false,
        message: "User not found or inactive",
      });
    }

    const role = user.Role;

    req.user = {
      id: user.id,
      email: user.email,
      role: role?.code ?? null,
      dataScope: role?.dataScope ?? "ASSIGNED",
      permissions: role
        ? role.RolePermission.map(
            (item) => item.Permission.code
          )
        : [],
    };

    return next();
  } catch (error) {
    return next(error);
  }
}
