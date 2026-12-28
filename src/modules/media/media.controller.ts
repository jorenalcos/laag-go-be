
import type { Request, Response, NextFunction } from "express";

import { associateMedia, getTourMedia, MediaError, persistUploadedImage, removeTourMedia, reorderTourMedia } from "./media.service";
import { associateMediaSchema, reorderMediaSchema, tourMediaParamsSchema } from "./media.validation";

function handle(error: unknown, next: NextFunction, res: Response) {
  if (error instanceof MediaError) return res.status(error.statusCode).json({ success: false, message: error.message });
  return next(error);
}

export const mediaController = {
  async upload(req: Request, res: Response, next: NextFunction) {
    try {
      if (!req.file) {
        return res.status(400).json({
          success: false,
          message: "Please provide an image file.",
        });
      }

      const folder = "laaggo/tours";

      const image = await persistUploadedImage(req.file.buffer, { folder });

      return res.status(201).json({
        success: true,
        message: "Image uploaded successfully.",
        data: image,
      });
    } catch (error) {
      return handle(error, next, res);
    }
  },

  async associate(req: Request, res: Response, next: NextFunction) {
    try {
      const params = tourMediaParamsSchema.safeParse(req.params);
      const body = associateMediaSchema.safeParse(req.body);
      if (!params.success || !body.success) return res.status(400).json({ success: false, message: "Validation failed" });
      const media = await associateMedia(params.data.tourId, body.data.mediaId, body.data.sortOrder);
      return res.status(201).json({ success: true, data: { media } });
    } catch (error) { return handle(error, next, res); }
  },

  async listTour(req: Request, res: Response, next: NextFunction) {
    try {
      const params = tourMediaParamsSchema.safeParse(req.params);
      if (!params.success) return res.status(400).json({ success: false, message: "Invalid tour ID" });
      const media = await getTourMedia(params.data.tourId);
      return res.status(200).json({ success: true, data: { media } });
    } catch (error) { return handle(error, next, res); }
  },

  async reorder(req: Request, res: Response, next: NextFunction) {
    try {
      const params = tourMediaParamsSchema.safeParse(req.params);
      const body = reorderMediaSchema.safeParse(req.body);
      if (!params.success || !body.success) return res.status(400).json({ success: false, message: "Validation failed" });
      const media = await reorderTourMedia(params.data.tourId, body.data.mediaIds);
      return res.status(200).json({ success: true, data: { media } });
    } catch (error) { return handle(error, next, res); }
  },

  async remove(req: Request, res: Response, next: NextFunction) {
    try {
      const params = tourMediaParamsSchema.safeParse(req.params);
      if (!params.success || !params.data.mediaId) return res.status(400).json({ success: false, message: "Invalid tour or media ID" });
      const media = await removeTourMedia(params.data.tourId, params.data.mediaId);
      return res.status(200).json({ success: true, message: "Media association removed", data: { media } });
    } catch (error) { return handle(error, next, res); }
  },
};
