import { DestinationStatus, Prisma } from "@prisma/client";
import { randomUUID } from "node:crypto";
import { destinationRepository } from "./destination.repository";
import type { AdminDestinationsQuery, CreateDestinationInput, UpdateDestinationInput } from "./destination.validation";
import { mediaRepository } from "../media/media.repository";
import { tourRepository } from "../tours/tour.repository";
import { findDefaultOrganization } from "../../lib/default-organization";

export class DestinationError extends Error {
  constructor(message: string, public statusCode: number) { super(message); this.name = "DestinationError"; }
}

function slugBase(value: string) {
  return value.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}

async function uniqueSlug(name: string, excludeId?: string) {
  const base = slugBase(name);
  if (!base) throw new DestinationError("Unable to generate a valid destination slug", 400);
  let slug = base;
  let suffix = 1;
  while (true) {
    const existing = await destinationRepository.findBySlug(slug);
    if (!existing || existing.id === excludeId) return slug;
    suffix += 1;
    slug = `${base}-${suffix}`;
  }
}

async function validateCover(coverMediaId: string | null | undefined) {
  if (coverMediaId && !(await mediaRepository.findAsset(coverMediaId))) {
    throw new DestinationError("Cover image was not found", 404);
  }
}

export const destinationService = {
  listAdmin(query: AdminDestinationsQuery) {
    return destinationRepository.listAdmin({ ...query, status: query.status as DestinationStatus | undefined });
  },
  async create(input: CreateDestinationInput) {
    await validateCover(input.coverMediaId);
    return destinationRepository.create({
      id: randomUUID(), slug: await uniqueSlug(input.name), name: input.name,
      description: input.description ?? null, country: input.country,
      region: input.region ?? null, city: input.city ?? null,
      status: DestinationStatus.ACTIVE,
      ...(input.coverMediaId ? { CoverMedia: { connect: { id: input.coverMediaId } } } : {}),
      updatedAt: new Date(),
    });
  },
  async update(id: string, input: UpdateDestinationInput) {
    const current = await destinationRepository.findById(id);
    if (!current) throw new DestinationError("Destination not found", 404);
    await validateCover(input.coverMediaId);
    const data: Prisma.DestinationUpdateInput = {};
    if (input.name !== undefined) {
      data.name = input.name;
    }
    if (input.description !== undefined) data.description = input.description;
    if (input.country !== undefined) data.country = input.country;
    if (input.region !== undefined) data.region = input.region;
    if (input.city !== undefined) data.city = input.city;
    if (input.coverMediaId !== undefined) {
      data.CoverMedia = input.coverMediaId ? { connect: { id: input.coverMediaId } } : { disconnect: true };
    }
    return destinationRepository.update(id, data);
  },
  async setStatus(id: string, status: DestinationStatus) {
    if (!(await destinationRepository.findById(id))) throw new DestinationError("Destination not found", 404);
    return destinationRepository.update(id, { status });
  },
  async listPublic() {
    const destinations = await destinationRepository.listPublic();
    return destinations.map(({ TourDestination, ...destination }) => ({ ...destination, publishedTourCount: TourDestination.length }));
  },
  async getPublicBySlug(slug: string) {
    const destination = await destinationRepository.findPublicBySlug(slug);
    if (!destination) throw new DestinationError("Destination not found", 404);
    const { TourDestination, ...details } = destination;
    return { ...details, publishedTourCount: TourDestination.length };
  },
  async assignTour(tourId: string, destinationIds: string[]) {
    const organization = await findDefaultOrganization();
    if (!(await tourRepository.findById(tourId, organization.id))) throw new DestinationError("Tour not found", 404);
    const uniqueIds = [...new Set(destinationIds)];
    if (uniqueIds.length !== destinationIds.length) throw new DestinationError("destinationIds must not contain duplicates", 400);
    const destinations = await Promise.all(uniqueIds.map((id) => destinationRepository.findById(id)));
    if (destinations.some((item) => !item || item.status !== DestinationStatus.ACTIVE)) {
      throw new DestinationError("One or more destinations were not found or are unavailable", 400);
    }
    await destinationRepository.replaceTourDestinations(tourId, uniqueIds);
    return tourRepository.findById(tourId, organization.id);
  },
};
