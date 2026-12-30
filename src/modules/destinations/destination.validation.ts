import { z } from "zod";

const optionalText = (max: number) => z.string().trim().max(max).nullable().optional();

export const createDestinationSchema = z.object({
  name: z.string().trim().min(2).max(120),
  description: optionalText(2000),
  country: z.string().trim().min(2).max(100),
  region: optionalText(120),
  city: optionalText(120),
  coverMediaId: z.string().trim().min(1).nullable().optional(),
}).strict();

export const updateDestinationSchema = createDestinationSchema.partial().refine(
  (value) => Object.keys(value).length > 0,
  { message: "At least one field must be provided" },
);

export const destinationStatusSchema = z.object({
  status: z.enum(["ACTIVE", "INACTIVE", "ARCHIVED"]),
}).strict();

export const destinationParamsSchema = z.object({ id: z.string().trim().min(1) });
export const destinationSlugParamsSchema = z.object({ slug: z.string().trim().min(1) });
export const adminDestinationsQuerySchema = z.object({
  search: z.string().trim().max(120).optional(),
  status: z.enum(["ACTIVE", "INACTIVE", "ARCHIVED"]).optional(),
});

export type CreateDestinationInput = z.infer<typeof createDestinationSchema>;
export type UpdateDestinationInput = z.infer<typeof updateDestinationSchema>;
export type AdminDestinationsQuery = z.infer<typeof adminDestinationsQuerySchema>;
