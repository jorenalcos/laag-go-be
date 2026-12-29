import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import jwt from "jsonwebtoken";

const JWT_SECRET = "test-jwt-secret";

const { findAuthContextById, findMembership } = vi.hoisted(() => ({
  findAuthContextById: vi.fn(),
  findMembership: vi.fn(),
}));

vi.mock("../../src/modules/auth/auth.repository", () => ({
  authRepository: {
    findAuthContextById,
  },
}));
vi.mock("../../src/lib/prisma", () => ({
  prisma: { organizationMember: { findFirst: findMembership } },
}));

function createMocks(authorization?: string) {
  const req = {
    headers: {
      authorization,
    },
    user: undefined,
  };

  const res = {
    status: vi.fn().mockReturnThis(),
    json: vi.fn().mockReturnThis(),
  };

  const next = vi.fn();

  return { req, res, next };
}

async function loadAuthenticate() {
  vi.resetModules();

  const { authenticate } = await import(
    "../../src/middleware/auth.middleware"
  );

  return authenticate;
}

function createToken(
  payload: Record<string, unknown> = {
    email: "admin@laaggo.local",
  },
  options: jwt.SignOptions = {}
) {
  return jwt.sign(payload, JWT_SECRET, {
    subject: "user-123",
    expiresIn: "1h",
    ...options,
  });
}

const activeAdminUser = {
  id: "user-123",
  email: "admin@laaggo.local",
  status: "ACTIVE",
  Role: {
    code: "ADMIN",
    dataScope: "ALL",
    RolePermission: [
      {
        Permission: {
          code: "tour:create",
        },
      },
      {
        Permission: {
          code: "tour:read",
        },
      },
    ],
  },
};

describe("authenticate middleware", () => {
  beforeEach(() => {
    vi.stubEnv("JWT_SECRET", JWT_SECRET);
    findAuthContextById.mockReset();
    findMembership.mockReset();
    findMembership.mockResolvedValue({ Organization: { id: "org-001", name: "CJ Cebu Adventures" } });
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("should return 500 when JWT_SECRET is missing", async () => {
    vi.stubEnv("JWT_SECRET", "");

    const authenticate = await loadAuthenticate();
    const { req, res, next } = createMocks();

    await authenticate(req as never, res as never, next);

    expect(res.status).toHaveBeenCalledWith(500);
    expect(res.json).toHaveBeenCalledWith({
      success: false,
      message: "Authentication configuration error",
    });
    expect(next).not.toHaveBeenCalled();
  });

  it("should return 401 when authorization header is missing", async () => {
    const authenticate = await loadAuthenticate();
    const { req, res, next } = createMocks();

    await authenticate(req as never, res as never, next);

    expect(res.status).toHaveBeenCalledWith(401);
    expect(res.json).toHaveBeenCalledWith({
      success: false,
      message: "Authentication required",
    });
    expect(findAuthContextById).not.toHaveBeenCalled();
  });

  it("should return 401 when authorization header is not Bearer", async () => {
    const authenticate = await loadAuthenticate();
    const { req, res, next } = createMocks("Basic abc123");

    await authenticate(req as never, res as never, next);

    expect(res.status).toHaveBeenCalledWith(401);
    expect(findAuthContextById).not.toHaveBeenCalled();
  });

  it("should return 401 when token is invalid", async () => {
    const authenticate = await loadAuthenticate();
    const { req, res, next } = createMocks("Bearer invalid-token");

    await authenticate(req as never, res as never, next);

    expect(res.status).toHaveBeenCalledWith(401);
    expect(res.json).toHaveBeenCalledWith({
      success: false,
      message: "Invalid or expired authentication token",
    });
    expect(findAuthContextById).not.toHaveBeenCalled();
  });

  it("should return 401 when token is expired", async () => {
    const authenticate = await loadAuthenticate();

    const token = createToken({}, {
      expiresIn: "-1h",
    });

    const { req, res, next } = createMocks(`Bearer ${token}`);

    await authenticate(req as never, res as never, next);

    expect(res.status).toHaveBeenCalledWith(401);
    expect(findAuthContextById).not.toHaveBeenCalled();
  });

  it("should return 401 when token payload is invalid", async () => {
    const authenticate = await loadAuthenticate();

    const token = jwt.sign(
      { email: "admin@laaggo.local" },
      JWT_SECRET,
      { expiresIn: "1h" }
    );

    const { req, res, next } = createMocks(`Bearer ${token}`);

    await authenticate(req as never, res as never, next);

    expect(res.status).toHaveBeenCalledWith(401);
    expect(res.json).toHaveBeenCalledWith({
      success: false,
      message: "Invalid authentication token",
    });
    expect(findAuthContextById).not.toHaveBeenCalled();
  });

  it("should authenticate an active user and attach RBAC context", async () => {
    findAuthContextById.mockResolvedValue(activeAdminUser);

    const authenticate = await loadAuthenticate();
    const token = createToken();

    const { req, res, next } = createMocks(`Bearer ${token}`);

    await authenticate(req as never, res as never, next);

    expect(findAuthContextById).toHaveBeenCalledWith("user-123");

    expect(req.user).toEqual({
      id: "user-123",
      email: "admin@laaggo.local",
      role: "ADMIN",
      dataScope: "ALL",
      organizationId: "org-001",
      organizationName: "CJ Cebu Adventures",
      permissions: ["tour:create", "tour:read"],
    });

    expect(next).toHaveBeenCalledOnce();
    expect(res.status).not.toHaveBeenCalled();
  });

  it("should return 401 when user does not exist", async () => {
    findAuthContextById.mockResolvedValue(null);

    const authenticate = await loadAuthenticate();
    const token = createToken();

    const { req, res, next } = createMocks(`Bearer ${token}`);

    await authenticate(req as never, res as never, next);

    expect(res.status).toHaveBeenCalledWith(401);
    expect(res.json).toHaveBeenCalledWith({
      success: false,
      message: "User not found or inactive",
    });
    expect(next).not.toHaveBeenCalled();
  });

  it("should return 401 when user is inactive", async () => {
    findAuthContextById.mockResolvedValue({
      ...activeAdminUser,
      status: "INACTIVE",
    });

    const authenticate = await loadAuthenticate();
    const token = createToken();

    const { req, res, next } = createMocks(`Bearer ${token}`);

    await authenticate(req as never, res as never, next);

    expect(res.status).toHaveBeenCalledWith(401);
    expect(next).not.toHaveBeenCalled();
  });

  it("should pass database errors to the error handler", async () => {
    const databaseError = new Error("Database unavailable");

    findAuthContextById.mockRejectedValue(databaseError);

    const authenticate = await loadAuthenticate();
    const token = createToken();

    const { req, res, next } = createMocks(`Bearer ${token}`);

    await authenticate(req as never, res as never, next);

    expect(next).toHaveBeenCalledWith(databaseError);
    expect(res.status).not.toHaveBeenCalled();
  });
});
