import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  findMany: vi.fn(),
  count: vi.fn(),
  findFirst: vi.fn(),
  updateMany: vi.fn(),
}));

vi.mock("../../src/lib/prisma", () => ({
  prisma: {
    inquiry: {
      findMany: mocks.findMany,
      count: mocks.count,
      findFirst: mocks.findFirst,
      updateMany: mocks.updateMany,
    },
  },
}));

import { inquiryRepository } from "../../src/modules/inquiries/inquiry.repository";

const operatorAccess = {
  userId: "operator-001",
  dataScope: "ASSIGNED" as const,
};

const adminAccess = {
  userId: "admin-001",
  dataScope: "ALL" as const,
};

describe("Inquiry Repository - Access Scope", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    mocks.findMany.mockResolvedValue([]);
    mocks.count.mockResolvedValue(0);
    mocks.findFirst.mockResolvedValue(null);
    mocks.updateMany.mockResolvedValue({ count: 0 });
  });

  describe("findMany", () => {
    const filters = {
      skip: 0,
      take: 10,
    };

    it("should only return inquiries assigned to the operator", async () => {
      await inquiryRepository.findMany(filters, operatorAccess);

      expect(mocks.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            assignedUserId: operatorAccess.userId,
          },
        }),
      );
    });

    it("should not restrict inquiries for Admin or Manager", async () => {
      await inquiryRepository.findMany(filters, adminAccess);

      expect(mocks.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {},
        }),
      );
    });

    it("should combine assignment scope with status and search filters", async () => {
      await inquiryRepository.findMany(
        {
          ...filters,
          status: "NEW" as never,
          search: "John",
        },
        operatorAccess,
      );

      expect(mocks.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            assignedUserId: operatorAccess.userId,
            status: "NEW",
            OR: expect.any(Array),
          }),
        }),
      );
    });
  });

  describe("count", () => {
    it("should count only inquiries assigned to the operator", async () => {
      await inquiryRepository.count({}, operatorAccess);

      expect(mocks.count).toHaveBeenCalledWith({
        where: {
          assignedUserId: operatorAccess.userId,
        },
      });
    });

    it("should count all inquiries for Admin or Manager", async () => {
      await inquiryRepository.count({}, adminAccess);

      expect(mocks.count).toHaveBeenCalledWith({
        where: {},
      });
    });
  });

  describe("findById", () => {
    it("should include the operator assignment restriction", async () => {
      await inquiryRepository.findById("inquiry-001", operatorAccess);

      expect(mocks.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            id: "inquiry-001",
            assignedUserId: operatorAccess.userId,
          },
        }),
      );
    });

    it("should allow Admin or Manager to find any inquiry by ID", async () => {
      await inquiryRepository.findById("inquiry-001", adminAccess);

      expect(mocks.findFirst).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            id: "inquiry-001",
          },
        }),
      );
    });
  });

  describe("update", () => {
    it("should restrict updates to inquiries assigned to the operator", async () => {
      await inquiryRepository.update(
        "inquiry-001",
        { internalNotes: "Updated notes" },
        operatorAccess,
      );

      expect(mocks.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            id: "inquiry-001",
            assignedUserId: operatorAccess.userId,
          },
        }),
      );
    });

    it("should allow Admin or Manager to update any inquiry", async () => {
      await inquiryRepository.update(
        "inquiry-001",
        { internalNotes: "Updated notes" },
        adminAccess,
      );

      expect(mocks.updateMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            id: "inquiry-001",
          },
        }),
      );
    });

    it("should return null when the inquiry is outside the operator's scope", async () => {
      mocks.updateMany.mockResolvedValue({ count: 0 });

      const result = await inquiryRepository.update(
        "inquiry-002",
        { internalNotes: "Updated notes" },
        operatorAccess,
      );

      expect(result).toBeNull();
      expect(mocks.findFirst).not.toHaveBeenCalled();
    });
  });
});
