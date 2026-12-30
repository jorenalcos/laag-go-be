import { Router } from "express";

import { itineraryController } from "./itinerary.controller";

const router = Router();

router.get("/", itineraryController.listPublic);
router.get("/:id", itineraryController.getPublicById);

export default router;
