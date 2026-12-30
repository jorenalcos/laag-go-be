import { beforeEach, describe, expect, it, vi } from "vitest";
import express from "express";
import request from "supertest";

const mocks = vi.hoisted(() => ({
  listPublic: vi.fn(),
  getPublicById: vi.fn(),
}));

vi.mock("../../src/modules/itineraries/itinerary.controller", () => ({
  itineraryController: {
    listPublic: mocks.listPublic,
    getPublicById: mocks.getPublicById,
  },
}));

import publicItineraryRoutes from "../../src/modules/itineraries/public-itinerary.routes";

function createApp() {
  const app = express();
  app.use("/public/itineraries", publicItineraryRoutes);
  return app;
}

describe("Public itinerary routes", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.listPublic.mockImplementation((_req, res) =>
      res.status(200).json({ success: true }),
    );
    mocks.getPublicById.mockImplementation((_req, res) =>
      res.status(200).json({ success: true }),
    );
  });

  it("provides the itinerary listing without authentication middleware", async () => {
    const response = await request(createApp()).get("/public/itineraries");

    expect(response.status).toBe(200);
    expect(mocks.listPublic).toHaveBeenCalled();
  });

  it("provides the itinerary detail endpoint", async () => {
    const response = await request(createApp()).get(
      "/public/itineraries/itinerary-001",
    );

    expect(response.status).toBe(200);
    expect(mocks.getPublicById).toHaveBeenCalled();
  });
});
