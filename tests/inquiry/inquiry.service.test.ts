
import { beforeEach, describe, expect, it, vi } from "vitest";
import { InquiryStatus } from "@prisma/client";

const mocks = vi.hoisted(() => ({
  findById: vi.fn(),
  findMany: vi.fn(),
  count: vi.fn(),
  update: vi.fn(),
}));

vi.mock("../../src/modules/inquiries/inquiry.repository", () => ({
  inquiryRepository: {
    findById: mocks.findById,
    findMany: mocks.findMany,
    count: mocks.count,
    update: mocks.update,
  },
}));

import {
  inquiryService,
  InquiryError,
} from "../../src/modules/inquiries/inquiry.service";

const operatorAccess = {
  userId: "operator-001",
  dataScope: "ASSIGNED" as const,
};

const adminAccess = {
  userId: "admin-001",
  dataScope: "ALL" as const,
};

const inquiry = {
  id: "inquiry-001",
  assignedUserId: operatorAccess.userId,
  guestName: "John Doe",
  guestEmail: "john@example.com",
  status: InquiryStatus.NEW,
};

describe("Inquiry Service - Access Scope", () => {
  beforeEach(() => {
    vi.resetAllMocks();

    mocks.findById.mockResolvedValue(inquiry);
    mocks.findMany.mockResolvedValue([inquiry]);
    mocks.count.mockResolvedValue(1);
    mocks.update.mockResolvedValue({
      ...inquiry,
      internalNotes: "Updated notes",
    });
  });

  describe("list", () => {
    it("should pass Operator access scope to the repository", async () => {
      await inquiryService.list(
        {
          page: 1,
          limit: 10,
        },
        operatorAccess,
      );

      expect(mocks.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          skip: 0,
          take: 10,
        }),
        operatorAccess,
      );

      expect(mocks.count).toHaveBeenCalledWith(
        expect.any(Object),
        operatorAccess,
      );
    });

    it("should pass Admin access scope to the repository", async () => {
      await inquiryService.list(
        {
          page: 1,
          limit: 10,
        },
        adminAccess,
      );

      expect(mocks.findMany).toHaveBeenCalledWith(
        expect.any(Object),
        adminAccess,
      );

      expect(mocks.count).toHaveBeenCalledWith(
        expect.any(Object),
        adminAccess,
      );
    });

    it("should calculate pagination using the scoped total", async () => {
      mocks.findMany.mockResolvedValue([inquiry]);
      mocks.count.mockResolvedValue(15);

      const result = await inquiryService.list(
        {
          page: 2,
          limit: 10,
        },
        operatorAccess,
      );

      expect(result.pagination).toEqual({
        page: 2,
        limit: 10,
        total: 15,
        totalPages: 2,
      });

      expect(mocks.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          skip: 10,
          take: 10,
        }),
        operatorAccess,
      );
    });
  });

  describe("getById", () => {
    it("should return an inquiry within the Operator's scope", async () => {
      const result = await inquiryService.getById(
        "inquiry-001",
        operatorAccess,
      );

      expect(mocks.findById).toHaveBeenCalledWith(
        "inquiry-001",
        operatorAccess,
      );

      expect(result).toEqual(inquiry);
    });

    it("should throw 404 when the inquiry is outside the Operator's scope", async () => {
      mocks.findById.mockResolvedValue(null);

      await expect(
        inquiryService.getById("inquiry-002", operatorAccess),
      ).rejects.toMatchObject({
        name: "InquiryError",
        message: "Inquiry not found",
        statusCode: 404,
      });
    });

    it("should allow Admin to retrieve an inquiry", async () => {
      await inquiryService.getById("inquiry-001", adminAccess);

      expect(mocks.findById).toHaveBeenCalledWith(
        "inquiry-001",
        adminAccess,
      );
    });
  });

  describe("update", () => {
    it("should update an inquiry within the Operator's scope", async () => {
      const result = await inquiryService.update(
        "inquiry-001",
        {
          internalNotes: "Updated notes",
        },
        operatorAccess,
      );

      expect(mocks.findById).toHaveBeenCalledWith(
        "inquiry-001",
        operatorAccess,
      );

      expect(mocks.update).toHaveBeenCalledWith(
        "inquiry-001",
        {
          internalNotes: "Updated notes",
        },
        operatorAccess,
      );

      expect(result.internalNotes).toBe("Updated notes");
    });

    it("should reject updating an inquiry outside the Operator's scope", async () => {
      mocks.findById.mockResolvedValue(null);

      await expect(
        inquiryService.update(
          "inquiry-002",
          {
            internalNotes: "Unauthorized update",
          },
          operatorAccess,
        ),
      ).rejects.toMatchObject({
        name: "InquiryError",
        message: "Inquiry not found",
        statusCode: 404,
      });

      expect(mocks.update).not.toHaveBeenCalled();
    });

    it("should reject moving an inquiry back to NEW", async () => {
      await expect(
        inquiryService.update(
          "inquiry-001",
          {
            status: InquiryStatus.NEW,
          },
          operatorAccess,
        ),
      ).rejects.toThrow(InquiryError);

      expect(mocks.update).not.toHaveBeenCalled();
    });

    it("should allow Admin to update an inquiry", async () => {
      await inquiryService.update(
        "inquiry-001",
        {
          internalNotes: "Admin update",
        },
        adminAccess,
      );

      expect(mocks.update).toHaveBeenCalledWith(
        "inquiry-001",
        {
          internalNotes: "Admin update",
        },
        adminAccess,
      );
    });
  });
});
