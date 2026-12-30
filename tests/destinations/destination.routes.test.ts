import express from "express";
import request from "supertest";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { AuthRequest } from "../../src/middleware/auth.middleware";

const state = vi.hoisted(() => ({
  user: undefined as { id: string; email: string; role: string; permissions: string[]; dataScope: "ALL" | "ASSIGNED" } | undefined,
  listPublic: vi.fn((_req: express.Request, res: express.Response) => res.status(200).json({ success: true, data: { destinations: [] } })),
  getPublicBySlug: vi.fn((_req: express.Request, res: express.Response) => res.status(200).json({ success: true })),
  listAdmin: vi.fn((_req: express.Request, res: express.Response) => res.status(200).json({ success: true, data: { destinations: [] } })),
  create: vi.fn((_req: express.Request, res: express.Response) => res.status(201).json({ success: true })),
  update: vi.fn((_req: express.Request, res: express.Response) => res.status(200).json({ success: true })),
  setStatus: vi.fn((_req: express.Request, res: express.Response) => res.status(200).json({ success: true })),
}));

vi.mock("../../src/middleware/auth.middleware", () => ({
  authenticate: (req: AuthRequest, res: express.Response, next: express.NextFunction) => {
    req.user = state.user;
    if (!state.user) return res.status(401).json({ success: false });
    next();
  },
}));
vi.mock("../../src/modules/destinations/destination.controller", () => ({ destinationController: state }));

import destinationRoutes from "../../src/modules/destinations/destination.routes";
import publicDestinationRoutes from "../../src/modules/destinations/public-destination.routes";

describe("Destination admin authorization", () => {
  const app = express()
    .use(express.json())
    .use("/destinations", destinationRoutes)
    .use("/public/destinations", publicDestinationRoutes);
  beforeEach(() => { vi.clearAllMocks(); state.user = undefined; });

  it("allows public destination listing without authentication", async () => {
    const response = await request(app).get("/destinations");
    expect(response.status).toBe(200);
    expect(state.listPublic).toHaveBeenCalledOnce();
  });

  it("keeps the previous public listing path available during frontend rollout", async () => {
    const response = await request(app).get("/public/destinations");
    expect(response.status).toBe(200);
    expect(state.listPublic).toHaveBeenCalledOnce();
  });

  it("requires authentication for admin destination listing", async () => {
    const response = await request(app).get("/destinations/admin");
    expect(response.status).toBe(401);
  });

  it("requires destination:read for listing and destination:manage for writes", async () => {
    state.user = { id: "manager", email: "manager@test", role: "MANAGER", dataScope: "ALL", permissions: ["destination:read"] };
    expect((await request(app).get("/destinations/admin")).status).toBe(200);
    expect((await request(app).post("/destinations").send({})).status).toBe(403);
    state.user.permissions = ["destination:manage"];
    expect((await request(app).post("/destinations").send({})).status).toBe(201);
  });
});
