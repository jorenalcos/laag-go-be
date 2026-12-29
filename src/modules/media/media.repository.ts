import { randomUUID } from "node:crypto";
import { Prisma } from "@prisma/client";
import { prisma } from "../../lib/prisma";

export const mediaRepository = {
  createAsset(data: Prisma.MediaAssetCreateInput) {
    return prisma.mediaAsset.create({ data });
  },
  findAsset(id: string) {
    return prisma.mediaAsset.findUnique({ where: { id } });
  },
  findTour(id: string, organizationId: string) {
    return prisma.tour.findFirst({ where: { id, organizationId }, select: { id: true } });
  },
  listTourMedia(tourId: string) {
    return prisma.tourMedia.findMany({
      where: { tourId },
      include: { MediaAsset: true },
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    });
  },
  async associate(tourId: string, mediaId: string, sortOrder: number) {
    return prisma.tourMedia.create({
      data: { id: randomUUID(), tourId, mediaId, sortOrder },
      include: { MediaAsset: true },
    });
  },
  async reorder(tourId: string, mediaIds: string[]) {
    return prisma.$transaction(async (tx) => {
      for (const [index, mediaId] of mediaIds.entries()) {
        await tx.tourMedia.update({ where: { tourId_mediaId: { tourId, mediaId } }, data: { sortOrder: -(index + 1) } });
      }
      for (const [sortOrder, mediaId] of mediaIds.entries()) {
        await tx.tourMedia.update({
          where: { tourId_mediaId: { tourId, mediaId } },
          data: { sortOrder },
        });
      }
      return tx.tourMedia.findMany({
        where: { tourId },
        include: { MediaAsset: true },
        orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
      });
    });
  },
  async removeAndCompact(tourId: string, mediaId: string, remainingIds: string[]) {
    return prisma.$transaction(async (tx) => {
      await tx.tourMedia.delete({ where: { tourId_mediaId: { tourId, mediaId } } });
      for (const [index, remainingId] of remainingIds.entries()) {
        await tx.tourMedia.update({ where: { tourId_mediaId: { tourId, mediaId: remainingId } }, data: { sortOrder: -(index + 1) } });
      }
      for (const [sortOrder, remainingId] of remainingIds.entries()) {
        await tx.tourMedia.update({ where: { tourId_mediaId: { tourId, mediaId: remainingId } }, data: { sortOrder } });
      }
      return tx.tourMedia.findMany({ where: { tourId }, include: { MediaAsset: true }, orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }] });
    });
  },
  remove(tourId: string, mediaId: string) {
    return prisma.tourMedia.delete({ where: { tourId_mediaId: { tourId, mediaId } } });
  },
};
