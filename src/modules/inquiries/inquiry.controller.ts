import type {
  NextFunction,
  Request,
  Response,
} from "express";

import type { AuthRequest } from "../../middleware/auth.middleware";

import {
  createInquirySchema,
  updateInquirySchema,
  assignInquirySchema,
  listInquiriesQuerySchema,
  inquiryParamsSchema,
} from "./inquiry.validation";

import {
  inquiryService,
  InquiryError,
} from "./inquiry.service";

function handleError(
  error: unknown,
  next: NextFunction,
  res: Response
) {
  if (error instanceof InquiryError) {
    return res.status(error.statusCode).json({
      success: false,
      message: error.message,
    });
  }

  return next(error);
}

export const inquiryController = {
  async create(req: Request, res: Response, next: NextFunction) {
    try {
      const validation = createInquirySchema.safeParse(req.body);

      if (!validation.success) {
        return res.status(400).json({
          success: false,
          message: "Validation failed",
          errors: validation.error.flatten(),
        });
      }

      const inquiry = await inquiryService.create(validation.data);

      return res.status(201).json({
        success: true,
        message: "Inquiry submitted successfully",
        data: { inquiry },
      });
    } catch (error) {
      return handleError(error, next, res);
    }
  },

  async list(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      if (!req.user) {
        return res.status(401).json({
          success: false,
          message: "Authentication required",
        });
      }

      const validation = listInquiriesQuerySchema.safeParse(req.query);

      if (!validation.success) {
        return res.status(400).json({
          success: false,
          message: "Invalid query parameters",
          errors: validation.error.flatten(),
        });
      }

      const result = await inquiryService.list(validation.data, {
        userId: req.user.id,
        dataScope: req.user.dataScope,
          organizationId: req.user.organizationId!,
      });

      return res.status(200).json({
        success: true,
        data: result,
      });
    } catch (error) {
      return handleError(error, next, res);
    }
  },

  async getById(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      if (!req.user) {
        return res.status(401).json({
          success: false,
          message: "Authentication required",
        });
      }

      const validation = inquiryParamsSchema.safeParse(req.params);

      if (!validation.success) {
        return res.status(400).json({
          success: false,
          message: "Invalid inquiry ID",
        });
      }

      const inquiry = await inquiryService.getById(
        validation.data.id,
        {
          userId: req.user.id,
          dataScope: req.user.dataScope,
          organizationId: req.user.organizationId!,
        }
      );

      return res.status(200).json({
        success: true,
        data: { inquiry },
      });
    } catch (error) {
      return handleError(error, next, res);
    }
  },

  async update(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      if (!req.user) {
        return res.status(401).json({
          success: false,
          message: "Authentication required",
        });
      }

      const params = inquiryParamsSchema.safeParse(req.params);
      const body = updateInquirySchema.safeParse(req.body);

      if (!params.success || !body.success) {
        return res.status(400).json({
          success: false,
          message: "Validation failed",
          errors: {
            params: params.success
              ? undefined
              : params.error.flatten(),
            body: body.success
              ? undefined
              : body.error.flatten(),
          },
        });
      }

      const inquiry = await inquiryService.update(
        params.data.id,
        body.data,
        {
          userId: req.user.id,
          dataScope: req.user.dataScope,
          organizationId: req.user.organizationId!,
        }
      );

      return res.status(200).json({
        success: true,
        message: "Inquiry updated successfully",
        data: { inquiry },
      });
    } catch (error) {
      return handleError(error, next, res);
    }
  },

  async assign(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      if (!req.user) {
        return res.status(401).json({
          success: false,
          message: "Authentication required",
        });
      }

      const params = inquiryParamsSchema.safeParse(req.params);
      const body = assignInquirySchema.safeParse(req.body);

      if (!params.success || !body.success) {
        return res.status(400).json({
          success: false,
          message: "Validation failed",
          errors: {
            params: params.success
              ? undefined
              : params.error.flatten(),
            body: body.success
              ? undefined
              : body.error.flatten(),
          },
        });
      }

      const inquiry = await inquiryService.assign(
        params.data.id,
        body.data,
        req.user.id,
        { userId: req.user.id, dataScope: req.user.dataScope, organizationId: req.user.organizationId! },
      );

      return res.status(200).json({
        success: true,
        message: "Inquiry assigned successfully",
        data: { inquiry },
      });
    } catch (error) {
      return handleError(error, next, res);
    }
  },

  async listAssignableUsers(req: AuthRequest, res: Response, next: NextFunction) {
    if (!req.user) return res.status(401).json({ success: false, message: "Authentication required" });
    try {
      const operators = await inquiryService.listAssignableUsers();
      return res.status(200).json({ success: true, data: { operators } });
    } catch (error) { return handleError(error, next, res); }
  },


  async getAssignmentHistory(
    req: AuthRequest,
    res: Response,
    next: NextFunction,
  ) {
    try {
      // 1. Check authentication
      if (!req.user) {
        return res.status(401).json({
          success: false,
          message: "Authentication required",
        });
      }

      // 2. Validate inquiry ID
      const params = inquiryParamsSchema.safeParse(req.params);

      if (!params.success) {
        return res.status(400).json({
          success: false,
          message: "Invalid inquiry ID",
          errors: params.error.flatten(),
        });
      }

      // 3. Validate pagination query
      const query = listInquiriesQuerySchema.safeParse(req.query);

      if (!query.success) {
        return res.status(400).json({
          success: false,
          message: "Invalid query parameters",
          errors: query.error.flatten(),
        });
      }

      // 4. Retrieve assignment history
      const result = await inquiryService.getAssignmentHistory(
        params.data.id,
        {
          userId: req.user.id,
          dataScope: req.user.dataScope,
          organizationId: req.user.organizationId!,
        },
        {
          page: query.data.page,
          limit: query.data.limit,
        },
      );

      // 5. Return response
      return res.status(200).json({
        success: true,
        data: {
          assignments: result.assignments,
          pagination: result.pagination,
        },
      });
    } catch (error) {
      return handleError(error, next, res);
    }
  },
};
