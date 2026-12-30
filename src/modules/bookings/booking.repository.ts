import { randomUUID } from "crypto";
import {
  BookingStatus,
  Prisma,
  QuotationStatus,
} from "@prisma/client";

import { prisma } from "../../lib/prisma";


const bookingInclude = {
  Inquiry: true,
  Quotation: {
    include: {
      QuotationItem: true,
    },
  },
  Organization: true,
};

export type BookingAccess = { userId: string; dataScope: "ALL" | "ASSIGNED"; organizationId: string };
function buildAccessWhere(access: BookingAccess): Prisma.BookingWhereInput {
  return { organizationId: access.organizationId, ...(access.dataScope === "ASSIGNED" && { Inquiry: { assignedUserId: access.userId } }) };
}

type CreateBookingData = {
  quotationId: string;
  providerCost: number;
  internalNotes?: string | null;
};

type UpdateBookingData = {
  internalNotes?: string | null;
};

export const bookingRepository = {
  async getPayments(id: string, access: BookingAccess) {
    const booking = await prisma.booking.findFirst({ where: { id, ...buildAccessWhere(access) }, select: { id: true, agreedTotal: true, currency: true } });
    if (!booking) return null;
    const payments = await prisma.payment.findMany({
      where: { bookingId: id },
      include: { RecordedBy: { select: { id: true, name: true } } },
      orderBy: [{ paidAt: "desc" }, { createdAt: "desc" }],
    });
    const totalPaid = payments.reduce((total, payment) => payment.status === "RECORDED" ? total.add(payment.amount) : total, new Prisma.Decimal(0));
    return { bookingTotal: booking.agreedTotal, totalPaid, balance: booking.agreedTotal.minus(totalPaid), currency: booking.currency, payments };
  },

  async recordPayment(id: string, data: { amount: number; method: "CASH" | "BANK_TRANSFER" | "GCASH" | "OTHER"; paidAt: Date; referenceNo?: string | null; notes?: string | null }, access: BookingAccess) {
    return prisma.$transaction(async (tx) => {
      // Lock the scoped booking row so concurrent records serialize before checking its balance.
      const scoped = await tx.booking.findFirst({ where: { id, ...buildAccessWhere(access) }, select: { id: true } });
      if (!scoped) throw new Error("BOOKING_NOT_FOUND");
      await tx.$queryRaw`SELECT "id" FROM "Booking" WHERE "id" = ${id} FOR UPDATE`;
      const booking = await tx.booking.findFirst({ where: { id, ...buildAccessWhere(access) }, select: { agreedTotal: true, currency: true, status: true } });
      if (!booking) throw new Error("BOOKING_NOT_FOUND");
      if (booking.status === BookingStatus.CANCELLED) throw new Error("BOOKING_CANCELLED");
      const paid = await tx.payment.aggregate({ where: { bookingId: id, status: "RECORDED" }, _sum: { amount: true } });
      const totalPaid = paid._sum.amount ?? new Prisma.Decimal(0);
      const amount = new Prisma.Decimal(data.amount);
      if (totalPaid.add(amount).greaterThan(booking.agreedTotal)) throw new Error("PAYMENT_OVERPAYMENT");
      const payment = await tx.payment.create({
        data: { id: randomUUID(), bookingId: id, amount, currency: booking.currency, method: data.method, paidAt: data.paidAt, referenceNo: data.referenceNo ?? null, notes: data.notes ?? null, recordedById: access.userId, createdAt: new Date(), updatedAt: new Date() },
        include: { RecordedBy: { select: { id: true, name: true } } },
      });
      const updatedTotal = totalPaid.add(amount);
      return { payment, bookingTotal: booking.agreedTotal, totalPaid: updatedTotal, balance: booking.agreedTotal.minus(updatedTotal), currency: booking.currency };
    });
  },

  async create(data: CreateBookingData, access: BookingAccess) {
    return prisma.$transaction(async (tx) => {
      const quotation = await tx.quotation.findFirst({
        where: {
          id: data.quotationId,
          Inquiry: { assignedOrganizationId: access.organizationId },
          ...(access.dataScope === "ASSIGNED" && { Inquiry: { assignedUserId: access.userId, assignedOrganizationId: access.organizationId } }),
        },
        include: {
          Inquiry: true,
        },
      });

      if (!quotation) {
        throw new Error("QUOTATION_NOT_FOUND");
      }

      if (quotation.status !== QuotationStatus.ACCEPTED) {
        throw new Error("QUOTATION_NOT_ACCEPTED");
      }

      const existingBooking = await tx.booking.findFirst({
        where: {
          OR: [
            { quotationId: quotation.id },
            { inquiryId: quotation.inquiryId },
          ],
        },
      });

      if (existingBooking) {
        throw new Error("BOOKING_ALREADY_EXISTS");
      }

      if (!access.organizationId) {
        throw new Error("ORGANIZATION_NOT_FOUND");
      }

      return tx.booking.create({
        data: {
          id: randomUUID(),
          inquiryId: quotation.inquiryId,
          quotationId: quotation.id,
          organizationId: access.organizationId,
          status: BookingStatus.PENDING_CONFIRMATION,
          currency: quotation.currency,
          agreedTotal: quotation.sellingTotal,
          providerCost: new Prisma.Decimal(data.providerCost),
          internalNotes: data.internalNotes ?? null,
          createdAt: new Date(),
          updatedAt: new Date(),
        },
        include: bookingInclude,
      });
    });
  },

  findById(id: string, access: BookingAccess) {
    return prisma.booking.findFirst({
      where: { id, ...buildAccessWhere(access) },
      include: bookingInclude,
    });
  },

  findMany(filters: {
    skip: number;
    take: number;
    status?: BookingStatus;
    inquiryId?: string;
    quotationId?: string;
  }, access: BookingAccess) {
    const where: Prisma.BookingWhereInput = {
      ...buildAccessWhere(access),
      ...(filters.status && { status: filters.status }),
      ...(filters.inquiryId && { inquiryId: filters.inquiryId }),
      ...(filters.quotationId && { quotationId: filters.quotationId }),
    };

    return prisma.booking.findMany({
      where,
      include: bookingInclude,
      orderBy: {
        createdAt: "desc",
      },
      skip: filters.skip,
      take: filters.take,
    });
  },

  count(filters: {
    status?: BookingStatus;
    inquiryId?: string;
    quotationId?: string;
  }, access: BookingAccess) {
    const where: Prisma.BookingWhereInput = {
      ...buildAccessWhere(access),
      ...(filters.status && { status: filters.status }),
      ...(filters.inquiryId && { inquiryId: filters.inquiryId }),
      ...(filters.quotationId && { quotationId: filters.quotationId }),
    };

    return prisma.booking.count({ where });
  },

  async update(id: string, data: UpdateBookingData, access: BookingAccess) {
    const result = await prisma.booking.updateMany({
      where: { id, ...buildAccessWhere(access) },
      data: {
        ...data,
        updatedAt: new Date(),
      },
    });
    if (result.count === 0) return null;
    return prisma.booking.findFirst({ where: { id, ...buildAccessWhere(access) }, include: bookingInclude });
  },

  async updateStatus(
    id: string,
    status: BookingStatus,
    timestamps: {
      confirmedAt?: Date | null;
      completedAt?: Date | null;
      cancelledAt?: Date | null;
    },
    access: BookingAccess,
  ) {
    const result = await prisma.booking.updateMany({
      where: { id, ...buildAccessWhere(access) },
      data: {
        status,
        ...timestamps,
        updatedAt: new Date(),
      },
    });
    if (result.count === 0) return null;
    return prisma.booking.findFirst({ where: { id, ...buildAccessWhere(access) }, include: bookingInclude });
  },
};
