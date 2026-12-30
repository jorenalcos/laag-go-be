import type { NextFunction, Request, Response } from "express";
import { DestinationStatus } from "@prisma/client";
import { adminDestinationsQuerySchema, createDestinationSchema, destinationParamsSchema, destinationSlugParamsSchema, destinationStatusSchema, updateDestinationSchema } from "./destination.validation";
import { DestinationError, destinationService } from "./destination.service";

function handle(error: unknown, next: NextFunction, res: Response) {
  if (error instanceof DestinationError) return res.status(error.statusCode).json({ success: false, message: error.message });
  return next(error);
}

export const destinationController = {
  async listAdmin(req: Request, res: Response, next: NextFunction) {
    try {
      const parsed = adminDestinationsQuerySchema.safeParse(req.query);
      if (!parsed.success) return res.status(400).json({ success: false, message: "Invalid query parameters", errors: parsed.error.flatten() });
      const destinations = await destinationService.listAdmin(parsed.data);
      return res.status(200).json({ success: true, data: { destinations } });
    } catch (error) { return handle(error, next, res); }
  },
  async create(req: Request, res: Response, next: NextFunction) {
    try {
      const parsed = createDestinationSchema.safeParse(req.body);
      if (!parsed.success) return res.status(400).json({ success: false, message: "Validation failed", errors: parsed.error.flatten() });
      const destination = await destinationService.create(parsed.data);
      return res.status(201).json({ success: true, data: { destination } });
    } catch (error) { return handle(error, next, res); }
  },
  async update(req: Request, res: Response, next: NextFunction) {
    try {
      const params = destinationParamsSchema.safeParse(req.params);
      const body = updateDestinationSchema.safeParse(req.body);
      if (!params.success || !body.success) return res.status(400).json({ success: false, message: "Validation failed" });
      const destination = await destinationService.update(params.data.id, body.data);
      return res.status(200).json({ success: true, data: { destination } });
    } catch (error) { return handle(error, next, res); }
  },
  async setStatus(req: Request, res: Response, next: NextFunction) {
    try {
      const params = destinationParamsSchema.safeParse(req.params);
      const body = destinationStatusSchema.safeParse(req.body);
      if (!params.success || !body.success) return res.status(400).json({ success: false, message: "Validation failed" });
      const destination = await destinationService.setStatus(params.data.id, body.data.status as DestinationStatus);
      return res.status(200).json({ success: true, data: { destination } });
    } catch (error) { return handle(error, next, res); }
  },
  async listPublic(_req: Request, res: Response, next: NextFunction) {
    try {
      const destinations = await destinationService.listPublic();
      return res.status(200).json({ success: true, data: { destinations } });
    } catch (error) { return handle(error, next, res); }
  },
  async getPublicBySlug(req: Request, res: Response, next: NextFunction) {
    try {
      const params = destinationSlugParamsSchema.safeParse(req.params);
      if (!params.success) return res.status(400).json({ success: false, message: "Invalid destination slug" });
      const destination = await destinationService.getPublicBySlug(params.data.slug);
      return res.status(200).json({ success: true, data: { destination } });
    } catch (error) { return handle(error, next, res); }
  },
};
