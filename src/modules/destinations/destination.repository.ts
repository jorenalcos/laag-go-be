import { Prisma, DestinationStatus, TourStatus } from "@prisma/client";
import { randomUUID } from "node:crypto";
import { prisma } from "../../lib/prisma";

const publicTourWhere: Prisma.TourWhereInput = {
  status: TourStatus.PUBLISHED,
  Organization: { status: "ACTIVE" },
};

export const destinationRepository = {
  listAdmin(filters: { search?: string; status?: DestinationStatus }) {
    return prisma.destination.findMany({
      where: {
        ...(filters.status && { status: filters.status }),
        ...(filters.search && { OR: [
          { name: { contains: filters.search, mode: "insensitive" } },
          { slug: { contains: filters.search, mode: "insensitive" } },
          { country: { contains: filters.search, mode: "insensitive" } },
          { city: { contains: filters.search, mode: "insensitive" } },
        ] }),
      },
      include: { CoverMedia: true, _count: { select: { TourDestination: true } } },
      orderBy: [{ name: "asc" }],
    });
  },
  findById(id: string) {
    return prisma.destination.findUnique({ where: { id }, include: { CoverMedia: true } });
  },
  findBySlug(slug: string) {
    return prisma.destination.findUnique({ where: { slug } });
  },
  create(data: Prisma.DestinationCreateInput) {
    return prisma.destination.create({ data, include: { CoverMedia: true } });
  },
  update(id: string, data: Prisma.DestinationUpdateInput) {
    return prisma.destination.update({ where: { id }, data, include: { CoverMedia: true } });
  },
  listPublic() {
    return prisma.destination.findMany({
      where: { status: DestinationStatus.ACTIVE },
      include: {
        CoverMedia: true,
        TourDestination: { where: { Tour: publicTourWhere }, select: { tourId: true } },
      },
      orderBy: [{ name: "asc" }],
    });
  },
  findPublicBySlug(slug: string) {
    return prisma.destination.findFirst({
      where: { slug, status: DestinationStatus.ACTIVE },
      include: {
        CoverMedia: true,
        TourDestination: { where: { Tour: publicTourWhere }, select: { tourId: true } },
      },
    });
  },
  async replaceTourDestinations(tourId: string, destinationIds: string[]) {
    return prisma.$transaction(async (tx) => {
      await tx.tourDestination.deleteMany({ where: { tourId } });
      if (destinationIds.length) {
        await tx.tourDestination.createMany({
          data: destinationIds.map((destinationId) => ({
            id: randomUUID(), tourId, destinationId,
          })),
        });
      }
    });
  },
};
