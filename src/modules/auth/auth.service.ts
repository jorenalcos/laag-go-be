import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { randomUUID } from "crypto";

import { authRepository } from "./auth.repository";
import type { LoginInput, RegisterInput } from "./auth.validation";
import { DEFAULT_ORGANIZATION_SLUG } from "../../lib/default-organization";

const JWT_SECRET = process.env.JWT_SECRET;

if (!JWT_SECRET) {
  throw new Error("JWT_SECRET environment variable is required");
}

export class AuthError extends Error {
  constructor(
    message: string,
    public statusCode: number
  ) {
    super(message);
    this.name = "AuthError";
  }
}

function mapUserWithRole(user: {
  id: string;
  name: string;
  email: string;
  phone: string | null;
  status: string;
  createdAt: Date;
  updatedAt: Date;
  Role: {
    code: string;
    name: string;
    dataScope: string;
    RolePermission: {
      Permission: {
        code: string;
      };
    }[];
  } | null;
  OrganizationMember?: { Organization: { id: string; name: string; slug: string; status: string } }[];
}) {
  const { Role, ...safeUser } = user;
  const OrganizationMember = user.OrganizationMember ?? [];
  const activeOrganization = OrganizationMember.find(
    ({ Organization }) => Organization.slug === DEFAULT_ORGANIZATION_SLUG && Organization.status === "ACTIVE",
  )?.Organization;

  return {
    ...safeUser,
    organization: activeOrganization ? { id: activeOrganization.id, name: activeOrganization.name } : null,
    role: Role
      ? {
          code: Role.code,
          name: Role.name,
          dataScope: Role.dataScope,
        }
      : null,
    permissions: Role
      ? Role.RolePermission.map(
          (item) => item.Permission.code
        )
      : [],
  };
}

function isUniqueViolation(error: unknown): boolean {
  return typeof error === "object" && error !== null && "code" in error && error.code === "P2002";
}

export const authService = {
  async register(input: RegisterInput) {
    const role = await authRepository.getOrCreateTravelerRole();
    if (!role || role.dataScope !== "ASSIGNED" || role.RolePermission.length > 0) {
      throw new AuthError("Traveler registration is not available right now", 503);
    }

    const passwordHash = await bcrypt.hash(input.password, 12);
    try {
      const user = await authRepository.createTraveler({
        id: randomUUID(),
        name: input.name,
        email: input.email.toLowerCase(),
        passwordHash,
        roleId: role.id,
        updatedAt: new Date(),
      });
      return {
        user: mapUserWithRole({
          ...user,
          OrganizationMember: [],
        }),
      };
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new AuthError("A user with this email already exists", 409);
      }
      throw error;
    }
  },

  async login(input: LoginInput) {
    const email = input.email.toLowerCase();

    const user = await authRepository.findByEmail(email);

    if (!user) {
      throw new AuthError("Invalid email or password", 401);
    }

    if (user.status !== "ACTIVE") {
      throw new AuthError("Your account is inactive", 403);
    }

    const passwordMatches = await bcrypt.compare(
      input.password,
      user.passwordHash
    );

    if (!passwordMatches) {
      throw new AuthError("Invalid email or password", 401);
    }

    const accessToken = jwt.sign(
      {
        sub: user.id,
        email: user.email,
      },
      JWT_SECRET,
      { expiresIn: "1d" }
    );

    const safeUser = mapUserWithRole({
      id: user.id,
      name: user.name,
      email: user.email,
      phone: user.phone,
      status: user.status,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
      Role: user.Role
        ? {
            code: user.Role.code,
            name: user.Role.name,
            dataScope: user.Role.dataScope,
            RolePermission: user.Role.RolePermission.map(
              (item) => ({
                Permission: {
                  code: item.Permission.code,
                },
              })
            ),
          }
        : null,
      OrganizationMember: user.OrganizationMember,
    });

    return {
      user: safeUser,
      accessToken,
      tokenType: "Bearer",
      expiresIn: 86400,
    };
  },

  async getCurrentUser(userId: string) {
    const user = await authRepository.findById(userId);

    if (!user || user.status !== "ACTIVE") {
      throw new AuthError("User not found or inactive", 401);
    }

    return mapUserWithRole(user);
  },
};
