import { Router } from "express";
import { destinationController } from "./destination.controller";

const router = Router();
router.get("/", destinationController.listPublic);
router.get("/:slug", destinationController.getPublicBySlug);
export default router;
