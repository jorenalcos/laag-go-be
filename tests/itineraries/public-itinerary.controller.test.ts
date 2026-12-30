import { beforeEach, describe, expect, it, vi } from "vitest";
import type { NextFunction, Request, Response } from "express";

const mocks = vi.hoisted(() => ({
  listPublic: vi.fn(),
  getPublicById: vi.fn(),
}));

vi.mock("../../src/modules/itineraries/itinerary.service", () => ({
  itineraryService: mocks,
  ItineraryError: class ItineraryError extends Error {
    constructor(
      message: string,
      public statusCode: number,
    ) {
      super(message);
      this.name = "ItineraryError";
    }
  },
}));

import { itineraryController } from "../../src/modules/itineraries/itinerary.controller";
import { ItineraryError } from "../../src/modules/itineraries/itinerary.service";

function createResponse() {
  const response = {
    status: vi.fn(),
    json: vi.fn(),
  };
  response.status.mockReturnValue(response);
  response.json.mockReturnValue(response);
  return response;
}

function createRequest(data: {
  params?: Record<string, string>;
  query?: Record<string, string>;
} = {}) {
  return {
    params: data.params ?? {},
    query: data.query ?? {},
  };
}

describe("Public itinerary controller", () => {
  let response: ReturnType<typeof createResponse>;
  let next: NextFunction;

  beforeEach(() => {
    vi.clearAllMocks();
    response = createResponse();
    next = vi.fn();
  });

  it("validates and forwards public listing query parameters", async () => {
    const result = {
      items: [],
      pagination: { page: 2, limit: 5, total: 0, totalPages: 0 },
    };
    mocks.listPublic.mockResolvedValue(result);

    await itineraryController.listPublic(
      createRequest({
        query: { page: "2", limit: "5", search: " Cebu " },
      }) as Request,
      response as unknown as Response,
      next,
    );

    expect(mocks.listPublic).toHaveBeenCalledWith({
      page: 2,
      limit: 5,
      search: "Cebu",
    });
    expect(response.status).toHaveBeenCalledWith(200);
    expect(response.json).toHaveBeenCalledWith({ success: true, data: result });
  });

  it("returns 400 for invalid listing parameters", async () => {
    await itineraryController.listPublic(
      createRequest({ query: { limit: "0" } }) as Request,
      response as unknown as Response,
      next,
    );

    expect(response.status).toHaveBeenCalledWith(400);
    expect(mocks.listPublic).not.toHaveBeenCalled();
  });

  it("returns 404 for a missing or unpublished itinerary", async () => {
    mocks.getPublicById.mockRejectedValue(
      new ItineraryError("Published itinerary not found", 404),
    );

    await itineraryController.getPublicById(
      createRequest({ params: { id: "missing" } }) as Request,
      response as unknown as Response,
      next,
    );

    expect(next).not.toHaveBeenCalled();
    expect(response.status).toHaveBeenCalledWith(404);
    expect(response.json).toHaveBeenCalledWith({
      success: false,
      message: "Published itinerary not found",
    });
  });
});
