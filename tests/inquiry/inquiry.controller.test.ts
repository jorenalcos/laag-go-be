import { describe, it, expect, vi, beforeEach } from "vitest";
import type { Response, NextFunction } from "express";
import type { AuthRequest } from "../../src/middleware/auth.middleware";

const { mockAssign } = vi.hoisted(() => ({
  mockAssign: vi.fn(),
}));

vi.mock("../../src/modules/inquiries/inquiry.service", async (importOriginal) => {
  const actual =
    await importOriginal<
      typeof import("../../src/modules/inquiries/inquiry.service")
    >();

  return {
    ...actual,
    inquiryService: {
      ...actual.inquiryService,
      assign: mockAssign,
    },
  };
});

import { inquiryController } from "../../src/modules/inquiries/inquiry.controller";

describe("Inquiry Controller - Assignment", () => {
  let req: AuthRequest;
  let res: Response;
  let next: NextFunction;

  let statusMock: ReturnType<typeof vi.fn>;
  let jsonMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    vi.clearAllMocks();

    req = {
      params: { id: "inquiry-1" },
      body: { assignedUserId: "operator-1" },
      user: {
        id: "manager-001",
        email: "manager@laaggo.com",
        role: "MANAGER",
        dataScope: "ALL",
        permissions: ["inquiry:assign"],
      },
    } as unknown as AuthRequest;

    statusMock = vi.fn().mockReturnThis();
    jsonMock = vi.fn();

    res = {
      status: statusMock,
      json: jsonMock,
    } as unknown as Response;

    next = vi.fn();
  });

  it("should assign an inquiry successfully", async () => {
    const assignedInquiry = {
      id: "inquiry-1",
      assignedUserId: "operator-1",
    };

    mockAssign.mockResolvedValue(assignedInquiry);

    await inquiryController.assign(req, res, next);

    expect(mockAssign).toHaveBeenCalledWith(
      "inquiry-1",
      {
        assignedUserId: "operator-1",
      },
      "manager-001",
      { userId: "manager-001", dataScope: "ALL" },
    );

    expect(statusMock).toHaveBeenCalledWith(200);

    expect(jsonMock).toHaveBeenCalledWith({
      success: true,
      message: "Inquiry assigned successfully",
      data: {
        inquiry: assignedInquiry,
      },
    });

    expect(next).not.toHaveBeenCalled();
  });

  it("should return 400 when the assignment body is invalid", async () => {
    req.body = {};

    await inquiryController.assign(req, res, next);

    expect(statusMock).toHaveBeenCalledWith(400);

    expect(jsonMock).toHaveBeenCalledWith(
      expect.objectContaining({
        success: false,
        message: "Validation failed",
      })
    );

    expect(mockAssign).not.toHaveBeenCalled();
  });

  it("should return 400 when the inquiry ID is invalid", async () => {
    req.params = { id: "" };

    await inquiryController.assign(req, res, next);

    expect(statusMock).toHaveBeenCalledWith(400);

    expect(jsonMock).toHaveBeenCalledWith(
      expect.objectContaining({
        success: false,
        message: "Validation failed",
      })
    );

    expect(mockAssign).not.toHaveBeenCalled();
  });
});
