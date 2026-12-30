import { beforeEach, describe, expect, it, vi } from "vitest";
import { recordPaymentSchema } from "../../src/modules/bookings/booking.validation";
import { BookingError, bookingService } from "../../src/modules/bookings/booking.service";
import { bookingRepository } from "../../src/modules/bookings/booking.repository";

vi.mock("../../src/lib/prisma", () => ({ prisma: {} }));

const access = { userId: "actor-1", organizationId: "org-1", dataScope: "ALL" as const };
const valid = { amount: 125, method: "CASH", paidAt: "2026-12-29T10:00:00.000Z" };

describe("booking payment input", () => {
  it.each([0, -1])("rejects nonpositive amount %s", (amount) => {
    expect(recordPaymentSchema.safeParse({ ...valid, amount }).success).toBe(false);
  });

  it("accepts deposits, partial payments, and full payments as positive amounts", () => {
    for (const amount of [100, 450, 1000]) {
      expect(recordPaymentSchema.safeParse({ ...valid, amount }).success).toBe(true);
    }
  });

  it("validates payment method and date, and accepts optional metadata", () => {
    expect(recordPaymentSchema.safeParse({ ...valid, method: "GCASH", referenceNo: "TX-5", notes: "Deposit" }).success).toBe(true);
    expect(recordPaymentSchema.safeParse({ ...valid, method: "CARD" }).success).toBe(false);
    expect(recordPaymentSchema.safeParse({ ...valid, paidAt: "not-a-date" }).success).toBe(false);
  });
});

describe("booking payment service", () => {
  beforeEach(() => vi.restoreAllMocks());

  it("returns payment history and calculated balance from the repository", async () => {
    const summary = { bookingTotal: "1000.00", totalPaid: "250.00", balance: "750.00", currency: "PHP", payments: [] };
    vi.spyOn(bookingRepository, "getPayments").mockResolvedValue(summary as never);
    await expect(bookingService.getPayments("booking-1", access)).resolves.toEqual(summary);
  });

  it.each([
    ["BOOKING_NOT_FOUND", 404],
    ["BOOKING_CANCELLED", 400],
    ["PAYMENT_OVERPAYMENT", 400],
  ] as const)("maps %s to HTTP %s", async (reason, statusCode) => {
    vi.spyOn(bookingRepository, "recordPayment").mockRejectedValue(new Error(reason));
    await expect(bookingService.recordPayment("booking-1", recordPaymentSchema.parse(valid), access))
      .rejects.toMatchObject<Partial<BookingError>>({ statusCode });
  });

  it("passes the authenticated user as the recorded-by actor", async () => {
    const result = { payment: {}, bookingTotal: "1000", totalPaid: "125", balance: "875", currency: "PHP" };
    const record = vi.spyOn(bookingRepository, "recordPayment").mockResolvedValue(result as never);
    await bookingService.recordPayment("booking-1", recordPaymentSchema.parse(valid), access);
    expect(record).toHaveBeenCalledWith("booking-1", expect.objectContaining({ amount: 125 }), access);
  });
});
