import type {
  NextFunction,
  Request,
  Response,
} from "express";

import jwt, { type JwtPayload } from "jsonwebtoken";

import { authRepository } from "../modules/auth/auth.repository";
import { DEFAULT_ORGANIZATION_SLUG } from "../lib/default-organization";
import { prisma } from "../lib/prisma";

const JWT_SECRET = process.env.JWT_SECRET;

export interface AuthRequest extends Request {
  user?: {
    id: string;
    email: string;
    role: string | null;
    permissions: string[];
    dataScope: "ALL" | "ASSIGNED";
    organizationId: string | null;
    organizationName: string | null;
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
    const membership = await prisma.organizationMember.findFirst({
      where: {
        userId: user.id,
        Organization: { slug: DEFAULT_ORGANIZATION_SLUG, status: "ACTIVE" },
      },
      select: { Organization: { select: { id: true, name: true } } },
    });

    req.user = {
      id: user.id,
      email: user.email,
      role: role?.code ?? null,
      dataScope: role?.dataScope ?? "ASSIGNED",
      organizationId: membership?.Organization.id ?? null,
      organizationName: membership?.Organization.name ?? null,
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
