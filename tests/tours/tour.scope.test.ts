import express from "express";
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AuthRequest } from "../../src/middleware/auth.middleware";

const state = vi.hoisted(() => ({
  user: undefined as { id: string; email: string; role: string; permissions: string[]; dataScope: "ALL" | "ASSIGNED" } | undefined,
  list: vi.fn(),
  handler: vi.fn(),
}));

vi.mock("../../src/middleware/auth.middleware", () => ({
  authenticate: (req: AuthRequest, _res: express.Response, next: express.NextFunction) => {
    req.user = state.user;
    next();
  },
}));
vi.mock("../../src/middleware/organization.middleware", () => ({
  requireDefaultOrganizationMember: (_req: unknown, _res: unknown, next: () => void) => next(),
}));
vi.mock("../../src/modules/tours/tour.controller", () => ({
  tourController: {
    create: state.handler,
    list: state.list,
    getById: state.handler,
    update: state.handler,
    setDestinations: state.handler,
    updateStatus: state.handler,
    archive: state.handler,
  },
}));

import tourRoutes from "../../src/modules/tours/tour.routes";

describe("tour routes data scope", () => {
  const app = express().use("/tours", tourRoutes);

  beforeEach(() => {
    vi.clearAllMocks();
    state.user = {
      id: "operator-1",
      email: "operator@example.com",
      role: "OPERATOR",
      permissions: ["tour:read"],
      dataScope: "ASSIGNED",
    };
    state.list.mockImplementation((_req: express.Request, res: express.Response) => res.status(200).json({ success: true }));
  });

  it("denies ASSIGNED operators because tours have no per-user assignment relation", async () => {
    const response = await request(app).get("/tours");

    expect(response.status).toBe(403);
    expect(state.list).not.toHaveBeenCalled();
  });

  it("allows an ALL-scope user with tour:read", async () => {
    state.user = { ...state.user!, role: "ADMIN", dataScope: "ALL" };

    const response = await request(app).get("/tours");

    expect(response.status).toBe(200);
    expect(state.list).toHaveBeenCalledOnce();
  });

  it("requires tour:update for destination assignment", async () => {
    state.user = { ...state.user!, role: "ADMIN", dataScope: "ALL", permissions: ["tour:read"] };
    state.handler.mockImplementation((_req: express.Request, res: express.Response) => res.status(200).json({ success: true }));

    const denied = await request(app).patch("/tours/tour-1/destinations").send({ destinationIds: [] });
    expect(denied.status).toBe(403);

    state.user.permissions = ["tour:update"];
    const allowed = await request(app).patch("/tours/tour-1/destinations").send({ destinationIds: [] });
    expect(allowed.status).toBe(200);
    expect(state.handler).toHaveBeenCalledOnce();
  });
});
