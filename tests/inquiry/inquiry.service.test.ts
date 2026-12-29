
import { beforeEach, describe, expect, it, vi } from "vitest";
import { InquiryStatus } from "@prisma/client";

const mocks = vi.hoisted(() => ({
  findById: vi.fn(),
  findMany: vi.fn(),
  count: vi.fn(),
  update: vi.fn(),
  findActiveAssigneeById: vi.fn(),
  assignUser: vi.fn(),
}));

vi.mock("../../src/modules/inquiries/inquiry.repository", () => ({
  inquiryRepository: {
    findById: mocks.findById,
    findMany: mocks.findMany,
    count: mocks.count,
    update: mocks.update,
    findActiveAssigneeById: mocks.findActiveAssigneeById,
    assignUser: mocks.assignUser,
  },
}));

import {
  inquiryService,
  InquiryError,
} from "../../src/modules/inquiries/inquiry.service";

const operatorAccess = {
  userId: "operator-001",
  dataScope: "ASSIGNED" as const,
  organizationId: "org-001",
};

const adminAccess = {
  userId: "admin-001",
  dataScope: "ALL" as const,
  organizationId: "org-001",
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

    mocks.findActiveAssigneeById.mockResolvedValue({
      id: "operator-002",
      name: "Test Operator",
      email: "operator@example.com",
      status: "ACTIVE",
      Role: { code: "OPERATOR" },
    });

    mocks.assignUser.mockResolvedValue({
      ...inquiry,
      assignedUserId: "operator-002",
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
          assignedOrganizationId: "org-001",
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
          assignedOrganizationId: "org-001",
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
          assignedOrganizationId: "org-001",
        },
        adminAccess,
      );
    });
  });

  describe("assign", () => {
    it("allows an authorized Admin to assign an inquiry to themself", async () => {
      mocks.assignUser.mockResolvedValue({ ...inquiry, assignedUserId: adminAccess.userId });
      mocks.findActiveAssigneeById.mockResolvedValue({
        id: adminAccess.userId,
        name: "Test Admin",
        email: "admin@example.com",
        status: "ACTIVE",
        Role: { code: "ADMIN" },
      });
      const result = await inquiryService.assign(
        "inquiry-001",
        { assignedUserId: adminAccess.userId },
        adminAccess.userId,
        adminAccess,
      );

      expect(mocks.findById).toHaveBeenCalledWith("inquiry-001", adminAccess);

      expect(mocks.findActiveAssigneeById).toHaveBeenCalledWith(adminAccess.userId, "org-001");

      expect(mocks.assignUser).toHaveBeenCalledWith(
        "inquiry-001",
        adminAccess.userId,
        adminAccess.userId,
        adminAccess,
      );

      expect(result.assignedUserId).toBe(adminAccess.userId);
    });

    it("allows a Manager with inquiry:assign to assign an active Operator", async () => {
      await inquiryService.assign(
        "inquiry-001",
        { assignedUserId: "operator-002" },
        "manager-001",
        adminAccess,
      );

      expect(mocks.findActiveAssigneeById).toHaveBeenCalledWith("operator-002", "org-001");
      expect(mocks.assignUser).toHaveBeenCalledWith(
        "inquiry-001",
        "operator-002",
        "manager-001",
        adminAccess,
      );
    });

    it("should reject assignment when the inquiry does not exist", async () => {
      mocks.findById.mockResolvedValue(null);

      await expect(
        inquiryService.assign(
          "missing-inquiry",
          {
            assignedUserId: "operator-002",
          },
          "admin-001",
          adminAccess,
        )
      ).rejects.toMatchObject({
        name: "InquiryError",
        message: "Inquiry not found",
        statusCode: 404,
      });

      expect(mocks.findActiveAssigneeById).not.toHaveBeenCalled();
      expect(mocks.assignUser).not.toHaveBeenCalled();
    });

    it("should reject assignment to an inactive or invalid Admin or Operator", async () => {
      mocks.findActiveAssigneeById.mockResolvedValue(null);

      await expect(
        inquiryService.assign(
          "inquiry-001",
          {
            assignedUserId: "inactive-user",
          },
          "admin-001",
          adminAccess,
        )
      ).rejects.toMatchObject({
        name: "InquiryError",
        message: "Assigned user must be an active Admin or Operator",
        statusCode: 400,
      });

      expect(mocks.assignUser).not.toHaveBeenCalled();
    });

    it("should reject assignment if the repository cannot update the inquiry", async () => {
      mocks.assignUser.mockResolvedValue(null);

      await expect(
        inquiryService.assign(
          "inquiry-001",
          {
            assignedUserId: "operator-002",
          },
          "admin-001",
          adminAccess,
        )
      ).rejects.toMatchObject({
        name: "InquiryError",
        message: "Inquiry not found",
        statusCode: 404,
      });
    });
  });
});
