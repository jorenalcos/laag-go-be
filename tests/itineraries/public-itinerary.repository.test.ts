import { beforeEach, describe, expect, it, vi } from "vitest";

const prismaMock = vi.hoisted(() => ({
  itineraryTemplate: {
    findMany: vi.fn(),
    count: vi.fn(),
    findFirst: vi.fn(),
  },
}));

vi.mock("../../src/lib/prisma", () => ({ prisma: prismaMock }));

import { itineraryRepository } from "../../src/modules/itineraries/itinerary.repository";

describe("Public itinerary repository", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    prismaMock.itineraryTemplate.findMany.mockResolvedValue([]);
    prismaMock.itineraryTemplate.findFirst.mockResolvedValue(null);
    prismaMock.itineraryTemplate.count.mockResolvedValue(0);
  });

  it("lists only published itineraries from active organizations and visible related records", async () => {
    await itineraryRepository.findPublicMany({
      skip: 12,
      take: 12,
      search: "Cebu",
    });

    const [query] = prismaMock.itineraryTemplate.findMany.mock.calls[0];
    expect(query.where).toMatchObject({
      status: "PUBLISHED",
      Organization: { status: "ACTIVE" },
      name: { contains: "Cebu", mode: "insensitive" },
    });
    expect(query.include.Tour.where).toMatchObject({
      status: "PUBLISHED",
      Organization: { status: "ACTIVE" },
    });
    expect(query.include.Tour.include.TourDestination.where).toEqual({
      Destination: { status: "ACTIVE" },
    });
    expect(query.include.ItineraryTemplateStop.orderBy).toEqual([
      { dayNumber: "asc" },
      { sortOrder: "asc" },
    ]);
    expect(query).toMatchObject({ skip: 12, take: 12 });
  });

  it("counts only published itineraries from active organizations", async () => {
    await itineraryRepository.countPublic();

    expect(prismaMock.itineraryTemplate.count).toHaveBeenCalledWith({
      where: {
        status: "PUBLISHED",
        Organization: { status: "ACTIVE" },
      },
    });
  });

  it("looks up a detail only when the itinerary and organization are public", async () => {
    await itineraryRepository.findPublicById("itinerary-001");

    const [query] = prismaMock.itineraryTemplate.findFirst.mock.calls[0];
    expect(query.where).toEqual({
      id: "itinerary-001",
      status: "PUBLISHED",
      Organization: { status: "ACTIVE" },
    });
    expect(query.include.Tour.where).toMatchObject({
      status: "PUBLISHED",
      Organization: { status: "ACTIVE" },
    });
    expect(query.include.Tour.include.TourDestination.where).toEqual({
      Destination: { status: "ACTIVE" },
    });
  });
});
