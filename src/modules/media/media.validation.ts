
import { z } from "zod";

export const mediaFolderSchema = z.enum([
  "products",
  "categories",
  "tours",
  "itineraries",
  "organizations",
  "profiles",
]);

export const uploadMediaSchema = z.object({
  folder: mediaFolderSchema.default("tours"),
});

export type UploadMediaInput = z.infer<
  typeof uploadMediaSchema
>;

export const tourMediaParamsSchema = z.object({ tourId: z.string().trim().min(1), mediaId: z.string().trim().min(1).optional() });
export const associateMediaSchema = z.object({ mediaId: z.string().trim().min(1), sortOrder: z.number().int().min(0).optional() });
export const reorderMediaSchema = z.object({ mediaIds: z.array(z.string().trim().min(1)).min(1) });
