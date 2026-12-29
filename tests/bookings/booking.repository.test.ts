import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  findFirst: vi.fn(),
  findMany: vi.fn(),
  count: vi.fn(),
  updateMany: vi.fn(),
}));

vi.mock("../../src/lib/prisma", () => ({
  prisma: {
    booking: {
      findFirst: mocks.findFirst,
      findMany: mocks.findMany,
      count: mocks.count,
      updateMany: mocks.updateMany,
    },
  },
}));

import { bookingRepository } from "../../src/modules/bookings/booking.repository";

describe("booking repository data scope", () => {
  const access = { userId: "operator-1", dataScope: "ASSIGNED" as const };

  beforeEach(() => vi.clearAllMocks());

  it("scopes list, count, and detail to the assigned inquiry", async () => {
    mocks.findMany.mockResolvedValue([]);
    mocks.count.mockResolvedValue(0);
    mocks.findFirst.mockResolvedValue(null);

    await bookingRepository.findMany({ skip: 0, take: 10 }, access);
    await bookingRepository.count({}, access);
    await bookingRepository.findById("booking-1", access);

    expect(mocks.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { Inquiry: { assignedUserId: "operator-1" } },
    }));
    expect(mocks.count).toHaveBeenCalledWith({
      where: { Inquiry: { assignedUserId: "operator-1" } },
    });
    expect(mocks.findFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: "booking-1", Inquiry: { assignedUserId: "operator-1" } },
    }));
  });

  it("scopes updates and does not update a booking outside the assignment", async () => {
    mocks.updateMany.mockResolvedValue({ count: 0 });

    const result = await bookingRepository.update("booking-1", { internalNotes: "note" }, access);

    expect(result).toBeNull();
    expect(mocks.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: "booking-1", Inquiry: { assignedUserId: "operator-1" } },
    }));
    expect(mocks.findFirst).not.toHaveBeenCalled();
  });
});
