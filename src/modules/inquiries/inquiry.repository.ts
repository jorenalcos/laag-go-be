import { randomUUID } from "crypto";
import {
  Prisma,
  InquiryStatus,
  ItineraryStatus,
  TourStatus,
} from "@prisma/client";

import { prisma } from "../../lib/prisma";
import type { CreateInquiryInput } from "./inquiry.validation";

export type InquiryAccess = {
  userId: string;
  dataScope: "ALL" | "ASSIGNED";
  organizationId: string;
};

type InquiryData = Pick<
  CreateInquiryInput,
  | "guestName"
  | "guestEmail"
  | "guestPhone"
  | "startDate"
  | "endDate"
  | "guestCount"
  | "pickupLocation"
  | "specialRequests"
  | "tourId"
> & { assignedOrganizationId: string };

type GuestStopInput = NonNullable<
  NonNullable<CreateInquiryInput["itinerary"]>["stops"]
>[number];

type CreateGuestItineraryData = {
  templateId?: string | null;
  name: string;
  durationDays: number;
  notes?: string | null;
  stops: GuestStopInput[];
};

const inquiryInclude = {
  Tour: true,
  GuestItinerary: {
    include: {
      GuestItineraryStop: {
        orderBy: [
          { dayNumber: "asc" as const },
          { sortOrder: "asc" as const },
        ],
      },
    },
  },
};

function buildAccessWhere(
  access: InquiryAccess
): Prisma.InquiryWhereInput {
  if (access.dataScope === "ALL") {
    return { assignedOrganizationId: access.organizationId };
  }

  return {
    assignedUserId: access.userId,
    assignedOrganizationId: access.organizationId,
  };
}

function buildInquiryWhere(
  filters: {
    status?: InquiryStatus;
    search?: string;
  },
  access: InquiryAccess
): Prisma.InquiryWhereInput {
  return {
    ...buildAccessWhere(access),
    ...(filters.status && { status: filters.status }),
    ...(filters.search && {
      OR: [
        {
          guestName: {
            contains: filters.search,
            mode: "insensitive",
          },
        },
        {
          guestEmail: {
            contains: filters.search,
            mode: "insensitive",
          },
        },
        {
          guestPhone: {
            contains: filters.search,
            mode: "insensitive",
          },
        },
      ],
    }),
  };
}

export const inquiryRepository = {
  findOrganizationBySlug(slug: string) {
    return prisma.organization.findUnique({ where: { slug } });
  },

  findPublishedTour(id: string, organizationId: string) {
    return prisma.tour.findFirst({
      where: {
        id,
        organizationId,
        status: TourStatus.PUBLISHED,
        Organization: { status: "ACTIVE" },
      },
    });
  },

  findPublishedTemplate(id: string, organizationId: string) {
    return prisma.itineraryTemplate.findFirst({
      where: {
        id,
        organizationId,
        status: ItineraryStatus.PUBLISHED,
      },
      include: {
        ItineraryTemplateStop: {
          orderBy: [
            { dayNumber: "asc" },
            { sortOrder: "asc" },
          ],
        },
      },
    });
  },

  createWithItinerary(
    data: InquiryData,
    itinerary?: CreateGuestItineraryData
  ) {
    return prisma.$transaction(async (tx) => {
      const inquiry = await tx.inquiry.create({
        data: {
          id: randomUUID(),
          guestName: data.guestName,
          guestEmail: data.guestEmail.toLowerCase(),
          guestPhone: data.guestPhone ?? null,
          startDate: data.startDate ?? null,
          endDate: data.endDate ?? null,
          guestCount: data.guestCount,
          pickupLocation: data.pickupLocation ?? null,
          specialRequests: data.specialRequests ?? null,
          tourId: data.tourId ?? null,
          assignedOrganizationId: data.assignedOrganizationId,
          status: InquiryStatus.NEW,
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      });

      if (itinerary) {
        const guestItinerary = await tx.guestItinerary.create({
          data: {
            id: randomUUID(),
            inquiryId: inquiry.id,
            templateId: itinerary.templateId ?? null,
            name: itinerary.name,
            durationDays: itinerary.durationDays,
            notes: itinerary.notes ?? null,
            createdAt: new Date(),
            updatedAt: new Date(),
          },
        });

        if (itinerary.stops.length > 0) {
          await tx.guestItineraryStop.createMany({
            data: itinerary.stops.map((stop) => ({
              id: randomUUID(),
              guestItineraryId: guestItinerary.id,
              dayNumber: stop.dayNumber,
              sortOrder: stop.sortOrder,
              name: stop.name,
              description: stop.description ?? null,
              location: stop.location ?? null,
              durationMinutes: stop.durationMinutes ?? null,
            })),
          });
        }
      }

      return tx.inquiry.findUniqueOrThrow({
        where: { id: inquiry.id },
        include: inquiryInclude,
      });
    });
  },

  findMany(
    filters: {
      skip: number;
      take: number;
      status?: InquiryStatus;
      search?: string;
    },
    access: InquiryAccess
  ) {
    return prisma.inquiry.findMany({
      where: buildInquiryWhere(filters, access),
      include: inquiryInclude,
      skip: filters.skip,
      take: filters.take,
      orderBy: {
        createdAt: "desc",
      },
    });
  },

  count(
    filters: {
      status?: InquiryStatus;
      search?: string;
    },
    access: InquiryAccess
  ) {
    return prisma.inquiry.count({
      where: buildInquiryWhere(filters, access),
    });
  },

  findById(id: string, access: InquiryAccess) {
    return prisma.inquiry.findFirst({
      where: {
        id,
        ...buildAccessWhere(access),
      },
      include: inquiryInclude,
    });
  },

  async update(
    id: string,
    data: Prisma.InquiryUncheckedUpdateInput,
    access: InquiryAccess
  ) {
    const result = await prisma.inquiry.updateMany({
      where: {
        id,
        ...buildAccessWhere(access),
      },
      data: {
        ...data,
        updatedAt: new Date(),
      },
    });

    if (result.count === 0) {
      return null;
    }

    return prisma.inquiry.findFirst({
      where: {
        id,
        ...buildAccessWhere(access),
      },
      include: inquiryInclude,
    });
  },

  findActiveAssigneeById(userId: string, organizationId: string) {
    return prisma.user.findFirst({
      where: {
        id: userId,
        status: "ACTIVE",
        Role: {
          is: {
            code: { in: ["ADMIN", "OPERATOR"] },
          },
        },
        OrganizationMember: { some: { organizationId } },
      },
      select: {
        id: true,
        name: true,
        email: true,
        status: true,
        Role: {
          select: {
            code: true,
          },
        },
      },
    });
  },

  findActiveAssignees(organizationId: string) {
    return prisma.user.findMany({
      where: {
        status: "ACTIVE",
        Role: { is: { code: { in: ["ADMIN", "OPERATOR"] } } },
        OrganizationMember: { some: { organizationId } },
      },
      orderBy: [{ name: "asc" }, { id: "asc" }],
      select: { id: true, name: true, email: true, Role: { select: { code: true } } },
    });
  },


  async assignUser(
    inquiryId: string,
    userId: string,
    assignedById: string,
    access: InquiryAccess,
  ) {
    return prisma.$transaction(async (tx) => {
      const result = await tx.inquiry.updateMany({
        where: {
          id: inquiryId,
          ...buildAccessWhere(access),
        },
        data: {
          assignedUserId: userId,
          updatedAt: new Date(),
        },
      });

      if (result.count === 0) {
        return null;
      }

      await tx.inquiryAssignment.create({
        data: {
          id: randomUUID(),
          inquiryId,
          assignedUserId: userId,
          assignedById,
          assignedAt: new Date(),
        },
      });

      return tx.inquiry.findUnique({
        where: { id: inquiryId },
        include: inquiryInclude,
      });
    });
  },

  async findAssignmentHistory(
    inquiryId: string,
    pagination: {
      skip: number;
      take: number;
    },
  ) {
    const [assignments, total] = await prisma.$transaction([
      prisma.inquiryAssignment.findMany({
        where: { inquiryId },
        include: {
          AssignedUser: {
            select: {
              id: true,
              name: true,
              email: true,
            },
          },
          AssignedBy: {
            select: {
              id: true,
              name: true,
              email: true,
            },
          },
        },
        orderBy: {
          assignedAt: "desc",
        },
        skip: pagination.skip,
        take: pagination.take,
      }),

      prisma.inquiryAssignment.count({
        where: { inquiryId },
      }),
    ]);

    return {
      assignments,
      total,
    };
  },
};
