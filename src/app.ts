import express from "express";
import cors from "cors";
import helmet from "helmet";
import pinoHttp from "pino-http";
import { logger } from "./lib/logger";

import apiRoutes from "./routes";
import { errorMiddleware } from "./middleware/error.middleware";
import { apiRateLimiter } from "./middleware/rate-limit.middleware";

const app = express();
const productionFrontendOrigin = "https://laag-go-web.onrender.com";
const allowedOrigins = new Set([
  productionFrontendOrigin,
  ...(process.env.CORS_ORIGIN ?? "")
    .split(",")
    .map((origin) => origin.trim())
    .filter(Boolean),
]);

app.use(
  cors({
    origin: (origin, callback) => {
      // Allow requests without an Origin header (e.g. server-to-server).
      if (!origin || allowedOrigins.has(origin)) {
        return callback(null, true);
      }

      return callback(new Error("Origin not allowed by CORS"));
    },
  }),
);
app.use(helmet());
app.use(express.json({ limit: "2mb" }));
app.use(express.urlencoded({ extended: true }));
app.use(pinoHttp({ logger }));

app.get("/", (_req, res) => {
  res.json({
    success: true,
    name: "LaagGo API",
    version: "1.0.0",
  });
});

app.use("/api/v1", apiRateLimiter, apiRoutes);

app.use(errorMiddleware);

export default app;