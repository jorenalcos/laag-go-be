import { beforeEach, describe, expect, it, vi } from "vitest";
import { DestinationStatus } from "@prisma/client";

const { repo, media, tours, org } = vi.hoisted(() => ({
  repo: { listAdmin: vi.fn(), findById: vi.fn(), findBySlug: vi.fn(), create: vi.fn(), update: vi.fn(), listPublic: vi.fn(), findPublicBySlug: vi.fn(), replaceTourDestinations: vi.fn() },
  media: { findAsset: vi.fn() },
  tours: { findById: vi.fn() },
  org: { findDefaultOrganization: vi.fn() },
}));

vi.mock("../../src/modules/destinations/destination.repository", () => ({ destinationRepository: repo }));
vi.mock("../../src/modules/media/media.repository", () => ({ mediaRepository: media }));
vi.mock("../../src/modules/tours/tour.repository", () => ({ tourRepository: tours }));
vi.mock("../../src/lib/default-organization", () => org);

import { destinationService, DestinationError } from "../../src/modules/destinations/destination.service";

const dest = { id: "dest-1", slug: "moalboal", name: "Moalboal", status: DestinationStatus.ACTIVE };

describe("Destination service", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    repo.findBySlug.mockResolvedValue(null);
    repo.findById.mockResolvedValue(dest);
    repo.create.mockImplementation(async (input) => input);
    repo.update.mockImplementation(async (_id, input) => ({ ...dest, ...input }));
    media.findAsset.mockResolvedValue({ id: "media-1" });
    org.findDefaultOrganization.mockResolvedValue({ id: "org-1" });
    tours.findById.mockResolvedValue({ id: "tour-1" });
    repo.replaceTourDestinations.mockResolvedValue(undefined);
  });

  it("creates a destination with a generated stable slug and optional cover reference", async () => {
    const result = await destinationService.create({ name: "Moalboal!", country: "Philippines", coverMediaId: "media-1" });
    expect(result).toEqual(expect.objectContaining({ slug: "moalboal", country: "Philippines", name: "Moalboal!" }));
    expect(repo.create).toHaveBeenCalledWith(expect.objectContaining({ CoverMedia: { connect: { id: "media-1" } } }));
  });

  it("rejects an unknown cover asset", async () => {
    media.findAsset.mockResolvedValue(null);
    await expect(destinationService.create({ name: "Moalboal", country: "Philippines", coverMediaId: "missing" })).rejects.toThrow(DestinationError);
  });

  it("updates metadata without changing the existing public slug", async () => {
    await destinationService.update("dest-1", { name: "Cebu City" });
    expect(repo.update).toHaveBeenCalledWith("dest-1", expect.objectContaining({ name: "Cebu City" }));
    expect(repo.update.mock.calls[0][1]).not.toHaveProperty("slug");
  });

  it("returns public destinations with dynamic published tour counts", async () => {
    repo.listPublic.mockResolvedValue([{ ...dest, TourDestination: [{ tourId: "a" }, { tourId: "b" }] }]);
    await expect(destinationService.listPublic()).resolves.toEqual([{ ...dest, publishedTourCount: 2 }]);
  });

  it("returns 404 for inactive or missing public destinations", async () => {
    repo.findPublicBySlug.mockResolvedValue(null);
    await expect(destinationService.getPublicBySlug("private-place")).rejects.toMatchObject({ statusCode: 404 });
  });

  it("replaces tour assignments after validating tour scope and destinations", async () => {
    await destinationService.assignTour("tour-1", ["dest-1"]);
    expect(tours.findById).toHaveBeenCalledWith("tour-1", "org-1");
    expect(repo.replaceTourDestinations).toHaveBeenCalledWith("tour-1", ["dest-1"]);
  });

  it("replaces existing assignments and permits clearing all destinations", async () => {
    repo.findById.mockImplementation(async (id: string) => ({ ...dest, id }));
    await destinationService.assignTour("tour-1", ["dest-2", "dest-3"]);
    await destinationService.assignTour("tour-1", []);
    expect(repo.replaceTourDestinations).toHaveBeenNthCalledWith(1, "tour-1", ["dest-2", "dest-3"]);
    expect(repo.replaceTourDestinations).toHaveBeenNthCalledWith(2, "tour-1", []);
  });

  it("rejects duplicate destination assignments", async () => {
    await expect(destinationService.assignTour("tour-1", ["dest-1", "dest-1"])).rejects.toMatchObject({ statusCode: 400 });
    expect(repo.replaceTourDestinations).not.toHaveBeenCalled();
  });

  it("rejects archived destinations for assignment", async () => {
    repo.findById.mockResolvedValue({ ...dest, status: DestinationStatus.ARCHIVED });
    await expect(destinationService.assignTour("tour-1", ["dest-1"])).rejects.toMatchObject({ statusCode: 400, message: expect.stringContaining("unavailable") });
    expect(repo.replaceTourDestinations).not.toHaveBeenCalled();
  });

  it("rejects inactive or missing destinations and leaves current assignments unchanged", async () => {
    repo.findById.mockResolvedValueOnce({ ...dest, status: DestinationStatus.INACTIVE });
    await expect(destinationService.assignTour("tour-1", ["inactive"])).rejects.toMatchObject({ statusCode: 400 });
    repo.findById.mockResolvedValueOnce(null);
    await expect(destinationService.assignTour("tour-1", ["missing"])).rejects.toMatchObject({ statusCode: 400 });
    expect(repo.replaceTourDestinations).not.toHaveBeenCalled();
  });

  it("rejects tours outside the default organization", async () => {
    tours.findById.mockResolvedValue(null);
    await expect(destinationService.assignTour("foreign-tour", ["dest-1"])).rejects.toMatchObject({ statusCode: 404 });
    expect(repo.replaceTourDestinations).not.toHaveBeenCalled();
  });
});
