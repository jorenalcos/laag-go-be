import { beforeEach, describe, expect, it, vi } from "vitest";

const { destination } = vi.hoisted(() => ({ destination: { findMany: vi.fn(), findFirst: vi.fn() } }));
vi.mock("../../src/lib/prisma", () => ({ prisma: { destination } }));

import { destinationRepository } from "../../src/modules/destinations/destination.repository";

describe("Destination repository public visibility", () => {
  beforeEach(() => vi.clearAllMocks());

  it("lists only active destinations and counts only published tours from active organizations", async () => {
    destination.findMany.mockResolvedValue([]);
    await destinationRepository.listPublic();
    expect(destination.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { status: "ACTIVE" },
      include: expect.objectContaining({
        TourDestination: expect.objectContaining({
          where: { Tour: { status: "PUBLISHED", Organization: { status: "ACTIVE" } } },
        }),
      }),
    }));
  });

  it("does not return inactive destinations on public detail lookup", async () => {
    destination.findFirst.mockResolvedValue(null);
    await destinationRepository.findPublicBySlug("inactive-place");
    expect(destination.findFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: { slug: "inactive-place", status: "ACTIVE" },
    }));
  });
});
