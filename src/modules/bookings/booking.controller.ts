import type { NextFunction, Response } from "express";
import type { AuthRequest } from "../../middleware/auth.middleware";
import type { BookingAccess } from "./booking.repository";

import {
  createBookingSchema,
  updateBookingSchema,
  changeBookingStatusSchema,
  listBookingsQuerySchema,
  bookingParamsSchema,
  recordPaymentSchema,
} from "./booking.validation";

import {
  bookingService,
  BookingError,
} from "./booking.service";

function handleError(
  error: unknown,
  next: NextFunction,
  res: Response,
) {
  if (error instanceof BookingError) {
    return res.status(error.statusCode).json({
      success: false,
      message: error.message,
    });
  }

  return next(error);
}

function getAccess(req: AuthRequest, res: Response): BookingAccess | null {
  if (!req.user) {
    res.status(401).json({ success: false, message: "Authentication required" });
    return null;
  }
  if (!req.user.organizationId) return null;
  return { userId: req.user.id, dataScope: req.user.dataScope, organizationId: req.user.organizationId };
}

export const bookingController = {
  async getPayments(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const access = getAccess(req, res);
      if (!access) return;
      const params = bookingParamsSchema.safeParse(req.params);
      if (!params.success) return res.status(400).json({ success: false, message: "Invalid booking ID", errors: params.error.flatten() });
      const result = await bookingService.getPayments(params.data.id, access);
      return res.status(200).json({ success: true, message: "Booking payments retrieved successfully", data: result });
    } catch (error) { return handleError(error, next, res); }
  },

  async recordPayment(req: AuthRequest, res: Response, next: NextFunction) {
    try {
      const access = getAccess(req, res);
      if (!access) return;
      const params = bookingParamsSchema.safeParse(req.params);
      const body = recordPaymentSchema.safeParse(req.body);
      if (!params.success || !body.success) return res.status(400).json({ success: false, message: "Validation failed", errors: { params: params.success ? undefined : params.error.flatten(), body: body.success ? undefined : body.error.flatten() } });
      const result = await bookingService.recordPayment(params.data.id, body.data, access);
      return res.status(201).json({ success: true, message: "Payment recorded successfully", data: result });
    } catch (error) { return handleError(error, next, res); }
  },

  async create(
    req: AuthRequest,
    res: Response,
    next: NextFunction,
  ) {
    try {
      const access = getAccess(req, res);
      if (!access) return;
      const validation = createBookingSchema.safeParse(req.body);

      if (!validation.success) {
        return res.status(400).json({
          success: false,
          message: "Validation failed",
          errors: validation.error.flatten(),
        });
      }

      const booking = await bookingService.create(validation.data, access);

      return res.status(201).json({
        success: true,
        message: "Booking created successfully",
        data: { booking },
      });
    } catch (error) {
      return handleError(error, next, res);
    }
  },

  async list(
    req: AuthRequest,
    res: Response,
    next: NextFunction,
  ) {
    try {
      const access = getAccess(req, res);
      if (!access) return;
      const validation = listBookingsQuerySchema.safeParse(req.query);

      if (!validation.success) {
        return res.status(400).json({
          success: false,
          message: "Validation failed",
          errors: validation.error.flatten(),
        });
      }

      const result = await bookingService.list(validation.data, access);

      return res.status(200).json({
        success: true,
        message: "Bookings retrieved successfully",
        data: result,
      });
    } catch (error) {
      return handleError(error, next, res);
    }
  },

  async getById(
    req: AuthRequest,
    res: Response,
    next: NextFunction,
  ) {
    try {
      const access = getAccess(req, res);
      if (!access) return;
      const params = bookingParamsSchema.safeParse(req.params);

      if (!params.success) {
        return res.status(400).json({
          success: false,
          message: "Invalid booking ID",
          errors: params.error.flatten(),
        });
      }

      const booking = await bookingService.getById(params.data.id, access);

      return res.status(200).json({
        success: true,
        message: "Booking retrieved successfully",
        data: { booking },
      });
    } catch (error) {
      return handleError(error, next, res);
    }
  },

  async update(
    req: AuthRequest,
    res: Response,
    next: NextFunction,
  ) {
    try {
      const access = getAccess(req, res);
      if (!access) return;
      const params = bookingParamsSchema.safeParse(req.params);
      const body = updateBookingSchema.safeParse(req.body);

      if (!params.success || !body.success) {
        return res.status(400).json({
          success: false,
          message: "Validation failed",
          errors: {
            params: params.success ? undefined : params.error.flatten(),
            body: body.success ? undefined : body.error.flatten(),
          },
        });
      }

      const booking = await bookingService.update(
        params.data.id,
        body.data,
        access,
      );

      return res.status(200).json({
        success: true,
        message: "Booking updated successfully",
        data: { booking },
      });
    } catch (error) {
      return handleError(error, next, res);
    }
  },

  async changeStatus(
    req: AuthRequest,
    res: Response,
    next: NextFunction,
  ) {
    try {
      const access = getAccess(req, res);
      if (!access) return;
      const params = bookingParamsSchema.safeParse(req.params);
      const body = changeBookingStatusSchema.safeParse(req.body);

      if (!params.success || !body.success) {
        return res.status(400).json({
          success: false,
          message: "Validation failed",
          errors: {
            params: params.success ? undefined : params.error.flatten(),
            body: body.success ? undefined : body.error.flatten(),
          },
        });
      }

      const booking = await bookingService.changeStatus(
        params.data.id,
        body.data,
        access,
      );

      return res.status(200).json({
        success: true,
        message: "Booking status updated successfully",
        data: { booking },
      });
    } catch (error) {
      return handleError(error, next, res);
    }
  },
};
