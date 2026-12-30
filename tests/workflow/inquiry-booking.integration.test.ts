import { beforeEach, describe, expect, it, vi } from "vitest";
import { QuotationStatus } from "@prisma/client";

const { inquiryRepo, quotationRepo, bookingRepo } = vi.hoisted(() => ({
  inquiryRepo: { findPublishedTour: vi.fn(), createWithItinerary: vi.fn() },
  quotationRepo: { findInquiry: vi.fn(), createDraft: vi.fn(), findById: vi.fn(), updateStatus: vi.fn() },
  bookingRepo: { create: vi.fn() },
}));

vi.mock("../../src/modules/inquiries/inquiry.repository", () => ({ inquiryRepository: inquiryRepo }));
vi.mock("../../src/modules/quotations/quotation.repository", () => ({ quotationRepository: quotationRepo }));
vi.mock("../../src/modules/bookings/booking.repository", () => ({ bookingRepository: bookingRepo }));
vi.mock("../../src/lib/default-organization", () => ({
  findDefaultOrganization: vi.fn().mockResolvedValue({
    id: "default-organization",
    slug: "cj-cebu-adventures",
    status: "ACTIVE",
  }),
}));

import { inquiryService } from "../../src/modules/inquiries/inquiry.service";
import { quotationService } from "../../src/modules/quotations/quotation.service";
import { bookingService } from "../../src/modules/bookings/booking.service";

describe("inquiry to booking workflow service integration", () => {
  const adminAccess = { userId: "admin-1", dataScope: "ALL" as const };
  beforeEach(() => vi.clearAllMocks());

  it("creates a public inquiry, sends and accepts a quotation, then creates a pending booking", async () => {
    inquiryRepo.findPublishedTour.mockResolvedValue({ id: "tour-1" });
    inquiryRepo.createWithItinerary.mockResolvedValue({ id: "inquiry-1", status: "NEW", tourId: "tour-1" });
    const inquiry = await inquiryService.create({ guestName: "Guest Name", guestEmail: "guest@example.com", guestCount: 2, tourId: "tour-1" });
    expect(inquiry.id).toBe("inquiry-1");

    quotationRepo.findInquiry.mockResolvedValue(inquiry);
    quotationRepo.createDraft.mockResolvedValue({ id: "quote-1", inquiryId: inquiry.id, status: QuotationStatus.DRAFT });
    const quotation = await quotationService.create({ inquiryId: inquiry.id, currency: "PHP", items: [{ description: "Tour package", quantity: 2, unitPrice: 500 }] });
    expect(quotation.status).toBe(QuotationStatus.DRAFT);

    let status = QuotationStatus.DRAFT;
    quotationRepo.findById.mockImplementation(async () => ({ id: quotation.id, status, validUntil: null }));
    quotationRepo.updateStatus.mockImplementation(async (_id, nextStatus) => { status = nextStatus; return { id: quotation.id, status }; });
    await quotationService.changeStatus(quotation.id, { status: QuotationStatus.SENT });
    await quotationService.changeStatus(quotation.id, { status: QuotationStatus.ACCEPTED });
    expect(status).toBe(QuotationStatus.ACCEPTED);

    bookingRepo.create.mockResolvedValue({ id: "booking-1", inquiryId: inquiry.id, quotationId: quotation.id, status: "PENDING_CONFIRMATION" });
    const booking = await bookingService.create({ quotationId: quotation.id, providerCost: 600 }, adminAccess);
    expect(booking).toMatchObject({ inquiryId: inquiry.id, quotationId: quotation.id, status: "PENDING_CONFIRMATION" });
    expect(bookingRepo.create).toHaveBeenCalledOnce();
  });

  it("rejects booking creation when a booking already exists", async () => {
    bookingRepo.create.mockRejectedValue(new Error("BOOKING_ALREADY_EXISTS"));
    await expect(bookingService.create({ quotationId: "quote-1", providerCost: 0 }, adminAccess)).rejects.toMatchObject({ statusCode: 409 });
  });

  it("rejects quotations for missing inquiries and bookings from non-accepted quotations", async () => {
    quotationRepo.findInquiry.mockResolvedValue(null);
    await expect(quotationService.create({ inquiryId: "missing", currency: "PHP", items: [{ description: "Package", quantity: 1, unitPrice: 100 }] })).rejects.toMatchObject({ statusCode: 404 });
    bookingRepo.create.mockRejectedValue(new Error("QUOTATION_NOT_ACCEPTED"));
    await expect(bookingService.create({ quotationId: "draft-quote", providerCost: 0 }, adminAccess)).rejects.toMatchObject({ statusCode: 400 });
  });
});
