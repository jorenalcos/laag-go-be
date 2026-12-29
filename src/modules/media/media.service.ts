
import { randomUUID } from "node:crypto";
import { Readable } from "node:stream";

import cloudinary from "../../lib/cloudinary";
import { mediaRepository } from "./media.repository";
import { findDefaultOrganization } from "../../lib/default-organization";

export interface UploadImageOptions {
  folder: string;
}

export interface UploadedImage {
  id?: string;
  publicId: string;
  url: string;
  secureUrl: string;
  format: string;
  width: number;
  height: number;
  bytes: number;
}

export class MediaError extends Error {
  constructor(message: string, public statusCode: number) {
    super(message);
    this.name = "MediaError";
  }
}

export const uploadImage = (
  buffer: Buffer,
  options: UploadImageOptions,
): Promise<UploadedImage> => {
  return new Promise((resolve, reject) => {
    const publicId = randomUUID();

    const uploadStream = cloudinary.uploader.upload_stream(
      {
        folder: options.folder,
        public_id: publicId,
        resource_type: "image",
        transformation: [
          { quality: "auto", fetch_format: "auto" },
        ],
      },
      (error, result) => {
        if (error) {
          return reject(error);
        }

        if (!result) {
          return reject(new Error("Cloudinary returned no upload result."));
        }

        resolve({
          publicId: result.public_id,
          url: result.url,
          secureUrl: result.secure_url,
          format: result.format,
          width: result.width,
          height: result.height,
          bytes: result.bytes,
        });
      },
    );

    Readable.from(buffer).pipe(uploadStream);
  });
};

export async function persistUploadedImage(buffer: Buffer, options: UploadImageOptions) {
  const uploaded = await uploadImage(buffer, options);
  try {
    return await mediaRepository.createAsset({
      id: randomUUID(),
      publicId: uploaded.publicId,
      secureUrl: uploaded.secureUrl,
      format: uploaded.format,
      width: uploaded.width,
      height: uploaded.height,
      bytes: uploaded.bytes,
    });
  } catch (error) {
    // Keep the Cloudinary asset if persistence fails; it can be reconciled safely later.
    throw error;
  }
}

export async function associateMedia(tourId: string, mediaId: string, sortOrder?: number) {
  const organization = await findDefaultOrganization();
  if (!(await mediaRepository.findTour(tourId, organization.id))) throw new MediaError("Tour not found", 404);
  if (!(await mediaRepository.findAsset(mediaId))) throw new MediaError("Media not found", 404);
  try {
    const current = await mediaRepository.listTourMedia(tourId);
    const nextOrder = current.length ? Math.max(...current.map((item) => item.sortOrder)) + 1 : 0;
    return await mediaRepository.associate(tourId, mediaId, sortOrder ?? nextOrder);
  } catch (error) {
    if (error instanceof MediaError) throw error;
    if (typeof error === "object" && error !== null && "code" in error && error.code === "P2002") {
      throw new MediaError("Media is already associated with this tour or the display order is in use", 409);
    }
    throw error;
  }
}

export async function getTourMedia(tourId: string) {
  const organization = await findDefaultOrganization();
  if (!(await mediaRepository.findTour(tourId, organization.id))) throw new MediaError("Tour not found", 404);
  return mediaRepository.listTourMedia(tourId);
}

export async function reorderTourMedia(tourId: string, mediaIds: string[]) {
  const organization = await findDefaultOrganization();
  if (!(await mediaRepository.findTour(tourId, organization.id))) throw new MediaError("Tour not found", 404);
  const current = await mediaRepository.listTourMedia(tourId);
  const currentIds = new Set(current.map((item) => item.mediaId));
  if (mediaIds.length !== current.length || new Set(mediaIds).size !== mediaIds.length || mediaIds.some((id) => !currentIds.has(id))) {
    throw new MediaError("mediaIds must contain every media ID associated with this tour exactly once", 400);
  }
  return mediaRepository.reorder(tourId, mediaIds);
}

export async function removeTourMedia(tourId: string, mediaId: string) {
  const organization = await findDefaultOrganization();
  if (!(await mediaRepository.findTour(tourId, organization.id))) throw new MediaError("Tour not found", 404);
  const current = await mediaRepository.listTourMedia(tourId);
  if (!current.some((item) => item.mediaId === mediaId)) throw new MediaError("Tour media association not found", 404);
  const remaining = current.filter((item) => item.mediaId !== mediaId).map((item) => item.mediaId);
  return mediaRepository.removeAndCompact(tourId, mediaId, remaining);
}

export const deleteImage = async (publicId: string): Promise<void> => {
  const result = await cloudinary.uploader.destroy(publicId, {
    resource_type: "image",
    invalidate: true,
  });

  if (result.result !== "ok" && result.result !== "not found") {
    throw new Error(`Cloudinary deletion failed: ${result.result}`);
  }
};
