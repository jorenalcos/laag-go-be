import { Router } from "express";

import authRoutes from "../modules/auth/auth.routes";
import adminRoutes from "../modules/auth/admin.routes";
import tourRoutes from "../modules/tours/tour.routes";
import publicTourRoutes from "../modules/tours/public-tour.routes";
import itineraryRoutes from "../modules/itineraries/itinerary.routes";
import publicItineraryRoutes from "../modules/itineraries/public-itinerary.routes";
import quotationRoutes from "../modules/quotations/quotation.routes";
import bookingRoutes from "../modules/bookings/booking.routes";
import dashboardRoutes from "../modules/dashboard/dashboard.routes";
import mediaRoutes from "../modules/media/media.routes";
import destinationRoutes from "../modules/destinations/destination.routes";
import publicDestinationRoutes from "../modules/destinations/public-destination.routes";
import {
  inquiryRoutes,
  publicInquiryRoutes,
} from "../modules/inquiries/inquiry.routes";

const router = Router();

router.get("/health", (_req, res) => {
  res.status(200).json({
    success: true,
    message: "LaagGo API is running",
    timestamp: new Date().toISOString(),
  });
});

router.use("/auth", authRoutes);
router.use("/admin", adminRoutes);

router.use("/tours", tourRoutes);
router.use("/public/tours", publicTourRoutes);
router.use("/destinations", destinationRoutes);
router.use("/public/destinations", publicDestinationRoutes);
router.use("/public/itineraries", publicItineraryRoutes);
router.use("/itineraries", itineraryRoutes);
router.use("/public/inquiries", publicInquiryRoutes);
router.use("/inquiries", inquiryRoutes);
router.use("/quotations", quotationRoutes);
router.use("/bookings", bookingRoutes);
router.use("/dashboard", dashboardRoutes);
router.use("/media", mediaRoutes);

export default router;
