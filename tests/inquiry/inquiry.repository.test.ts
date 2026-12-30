import { beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  findMany: vi.fn(),
  count: vi.fn(),
  findFirst: vi.fn(),
  updateMany: vi.fn(),
  userFindFirst: vi.fn(),
  userFindMany: vi.fn(),

  // Assignment transaction mocks
  transaction: vi.fn(),
  txUpdateMany: vi.fn(),
  txFindUnique: vi.fn(),
  assignmentCreate: vi.fn(),
  tourFindFirst: vi.fn(),
  itineraryTemplateFindFirst: vi.fn(),
  organizationFindUnique: vi.fn(),
}));

vi.mock("../../src/lib/prisma", () => ({
  prisma: {
    $transaction: mocks.transaction,

    inquiry: {
      findMany: mocks.findMany,
      count: mocks.count,
      findFirst: mocks.findFirst,
      updateMany: mocks.updateMany,
    },
    organization: { findUnique: mocks.organizationFindUnique },
    tour: { findFirst: mocks.tourFindFirst },
    itineraryTemplate: { findFirst: mocks.itineraryTemplateFindFirst },

    inquiryAssignment: {
      create: mocks.assignmentCreate,
    },
    user: {
      findFirst: mocks.userFindFirst,
      findMany: mocks.userFindMany,
    },
  },
}));

import { inquiryRepository } from "../../src/modules/inquiries/inquiry.repository";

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

describe("Inquiry Repository - Access Scope", () => {
  beforeEach(() => {
    vi.clearAllMocks();

    mocks.findMany.mockResolvedValue([]);
    mocks.count.mockResolvedValue(0);
    mocks.findFirst.mockResolvedValue(null);
    mocks.updateMany.mockResolvedValue({ count: 0 });

    mocks.txUpdateMany.mockResolvedValue({ count: 1 });

    mocks.txFindUnique.mockResolvedValue({
      id: "inquiry-001",
      assignedUserId: "operator-002",
    });

    mocks.assignmentCreate.mockResolvedValue({
      id: "assignment-001",
    });

    mocks.transaction.mockImplementation(
      async (callback: (tx: any) => Promise<unknown>) =>
        callback({
          inquiry: {
            updateMany: mocks.txUpdateMany,
            findUnique: mocks.txFindUnique,
          },
          inquiryAssignment: {
            create: mocks.assignmentCreate,
          },
        }),
    );
  });

  it("validates active assignees against only the system Admin and Operator roles", async () => {
    mocks.userFindFirst.mockResolvedValue(null);
    mocks.userFindMany.mockResolvedValue([]);

    await inquiryRepository.findActiveAssigneeById("admin-001", "org-001");
    await inquiryRepository.findActiveAssignees("org-001");

    expect(mocks.userFindFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: {
        id: "admin-001",
        status: "ACTIVE",
        Role: { is: { code: { in: ["ADMIN", "OPERATOR"] } } },
        OrganizationMember: { some: { organizationId: "org-001" } },
      },
    }));
    expect(mocks.userFindMany).toHaveBeenCalledWith(expect.objectContaining({
      where: {
        status: "ACTIVE",
        Role: { is: { code: { in: ["ADMIN", "OPERATOR"] } } },
        OrganizationMember: { some: { organizationId: "org-001" } },
      },
      select: expect.objectContaining({ Role: { select: { code: true } } }),
    }));
  });

  it("only accepts published tours from active organizations for public inquiries", async () => {
    await inquiryRepository.findPublishedTour("tour-1", "org-001");
    expect(mocks.tourFindFirst).toHaveBeenCalledWith({
      where: { id: "tour-1", organizationId: "org-001", status: "PUBLISHED", Organization: { status: "ACTIVE" } },
    });
  });

  it("only accepts published itinerary templates from active organizations", async () => {
    await inquiryRepository.findPublishedTemplate("itinerary-1");

    expect(mocks.itineraryTemplateFindFirst).toHaveBeenCalledWith({
      where: {
        id: "itinerary-1",
        status: "PUBLISHED",
        Organization: { status: "ACTIVE" },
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
            assignedOrganizationId: "org-001",
          },
        }),
      );
    });

    it("should not restrict inquiries for Admin or Manager", async () => {
      await inquiryRepository.findMany(filters, adminAccess);

      expect(mocks.findMany).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { assignedOrganizationId: "org-001" },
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
            assignedOrganizationId: "org-001",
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
          assignedOrganizationId: "org-001",
        },
      });
    });

    it("should count all inquiries for Admin or Manager", async () => {
      await inquiryRepository.count({}, adminAccess);

      expect(mocks.count).toHaveBeenCalledWith({
        where: { assignedOrganizationId: "org-001" },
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
            assignedOrganizationId: "org-001",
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
            assignedOrganizationId: "org-001",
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
            assignedOrganizationId: "org-001",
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
            assignedOrganizationId: "org-001",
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


  describe("Inquiry Repository - Assignment Transaction", () => {
    beforeEach(() => {
      vi.clearAllMocks();

      mocks.txUpdateMany.mockResolvedValue({ count: 1 });

      mocks.txFindUnique.mockResolvedValue({
        id: "inquiry-001",
        assignedUserId: "operator-002",
      });

      mocks.assignmentCreate.mockResolvedValue({
        id: "assignment-001",
      });

      mocks.transaction.mockImplementation(
        async (callback: (tx: any) => Promise<unknown>) =>
          callback({
            inquiry: {
              updateMany: mocks.txUpdateMany,
              findUnique: mocks.txFindUnique,
            },
            inquiryAssignment: {
              create: mocks.assignmentCreate,
            },
          }),
      );
    });

    it("should update the inquiry and create assignment history", async () => {
      const result = await inquiryRepository.assignUser(
        "inquiry-001",
        "operator-002",
        "manager-001",
        adminAccess,
      );

      expect(mocks.transaction).toHaveBeenCalledOnce();

      expect(mocks.txUpdateMany).toHaveBeenCalledWith({
        where: {
          id: "inquiry-001",
          assignedOrganizationId: "org-001",
        },
        data: expect.objectContaining({
          assignedUserId: "operator-002",
          updatedAt: expect.any(Date),
        }),
      });

      expect(mocks.assignmentCreate).toHaveBeenCalledWith({
        data: expect.objectContaining({
          id: expect.any(String),
          inquiryId: "inquiry-001",
          assignedUserId: "operator-002",
          assignedById: "manager-001",
          assignedAt: expect.any(Date),
        }),
      });

      expect(mocks.txFindUnique).toHaveBeenCalledWith(
        expect.objectContaining({
          where: {
            id: "inquiry-001",
          },
        }),
      );

      expect(result).toEqual({
        id: "inquiry-001",
        assignedUserId: "operator-002",
      });
    });

    it("enforces ASSIGNED scope and keeps assignment history in the same transaction", async () => {
      const result = await inquiryRepository.assignUser(
        "inquiry-001",
        "admin-001",
        "admin-001",
        operatorAccess,
      );

      expect(mocks.txUpdateMany).toHaveBeenCalledWith(expect.objectContaining({
        where: {
          id: "inquiry-001",
          assignedUserId: operatorAccess.userId,
            assignedOrganizationId: "org-001",
        },
      }));
      expect(mocks.assignmentCreate).toHaveBeenCalledWith({
        data: expect.objectContaining({
          inquiryId: "inquiry-001",
          assignedUserId: "admin-001",
          assignedById: "admin-001",
        }),
      });
      expect(result).toEqual({ id: "inquiry-001", assignedUserId: "operator-002" });
    });

    it("should not create assignment history when inquiry does not exist", async () => {
      mocks.txUpdateMany.mockResolvedValue({ count: 0 });

      const result = await inquiryRepository.assignUser(
        "missing-inquiry",
        "operator-002",
        "manager-001",
        adminAccess,
      );

      expect(result).toBeNull();
      expect(mocks.assignmentCreate).not.toHaveBeenCalled();
      expect(mocks.txFindUnique).not.toHaveBeenCalled();
    });

    it("should propagate assignment history creation errors", async () => {
      mocks.assignmentCreate.mockRejectedValue(
        new Error("Assignment history creation failed"),
      );

      await expect(
        inquiryRepository.assignUser(
          "inquiry-001",
          "operator-002",
          "manager-001",
          adminAccess,
        ),
      ).rejects.toThrow("Assignment history creation failed");

      expect(mocks.txUpdateMany).toHaveBeenCalledOnce();
      expect(mocks.assignmentCreate).toHaveBeenCalledOnce();
      expect(mocks.txFindUnique).not.toHaveBeenCalled();
    });
  });

});
