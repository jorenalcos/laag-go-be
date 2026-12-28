import type { ErrorRequestHandler } from "express";
import multer from "multer";

export const errorMiddleware: ErrorRequestHandler = (
  err,
  _req,
  res,
  _next
) => {
  console.error(err);

  const statusCode = err instanceof multer.MulterError
    ? (err.code === "LIMIT_FILE_SIZE" ? 413 : 400)
    : typeof err.statusCode === "number" ? err.statusCode : 500;

  res.status(statusCode).json({
    success: false,
    message:
      statusCode === 500
        ? "Internal server error"
        : err.message || "Request failed",
  });
};
