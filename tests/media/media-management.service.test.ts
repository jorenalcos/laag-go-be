import { beforeEach, describe, expect, it, vi } from "vitest";

const { repository } = vi.hoisted(() => ({
  repository: {
    findTour: vi.fn(), findAsset: vi.fn(), listTourMedia: vi.fn(),
    associate: vi.fn(), reorder: vi.fn(), removeAndCompact: vi.fn(),
  },
}));

vi.mock("../../src/lib/prisma", () => ({
  prisma: { organization: { findUnique: vi.fn().mockResolvedValue({ id: "org-001", status: "ACTIVE" }) } },
}));

vi.mock("../../src/modules/media/media.repository", () => ({ mediaRepository: repository }));
import { associateMedia, getTourMedia, MediaError, removeTourMedia, reorderTourMedia } from "../../src/modules/media/media.service";

describe("tour media management", () => {
  beforeEach(() => vi.clearAllMocks());

  it("associates existing assets at the next display order", async () => {
    repository.findTour.mockResolvedValue({ id: "tour-1" });
    repository.findAsset.mockResolvedValue({ id: "asset-1" });
    repository.listTourMedia.mockResolvedValue([{ sortOrder: 0 }, { sortOrder: 3 }]);
    repository.associate.mockResolvedValue({ mediaId: "asset-1", sortOrder: 4 });
    await expect(associateMedia("tour-1", "asset-1")).resolves.toMatchObject({ sortOrder: 4 });
    expect(repository.associate).toHaveBeenCalledWith("tour-1", "asset-1", 4);
  });

  it("rejects missing tour and media records", async () => {
    repository.findTour.mockResolvedValue(null);
    await expect(associateMedia("missing", "asset-1")).rejects.toMatchObject({ statusCode: 404 });
    repository.findTour.mockResolvedValue({ id: "tour-1" });
    repository.findAsset.mockResolvedValue(null);
    await expect(associateMedia("tour-1", "missing")).rejects.toBeInstanceOf(MediaError);
  });

  it("returns media ordered by the repository and validates complete reorder sets", async () => {
    repository.findTour.mockResolvedValue({ id: "tour-1" });
    repository.listTourMedia.mockResolvedValue([{ mediaId: "a" }, { mediaId: "b" }]);
    await expect(getTourMedia("tour-1")).resolves.toHaveLength(2);
    await expect(reorderTourMedia("tour-1", ["a", "a"])).rejects.toMatchObject({ statusCode: 400 });
    await reorderTourMedia("tour-1", ["b", "a"]);
    expect(repository.reorder).toHaveBeenCalledWith("tour-1", ["b", "a"]);
  });

  it("removes only the tour association and compacts its order", async () => {
    repository.findTour.mockResolvedValue({ id: "tour-1" });
    repository.listTourMedia.mockResolvedValue([{ mediaId: "a" }, { mediaId: "b" }]);
    repository.removeAndCompact.mockResolvedValue([{ mediaId: "b", sortOrder: 0 }]);
    await removeTourMedia("tour-1", "a");
    expect(repository.removeAndCompact).toHaveBeenCalledWith("tour-1", "a", ["b"]);
  });
});
