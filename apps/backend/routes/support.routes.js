import express from "express";
import protect from "../middleware/auth.middleware.js";
import { verifyAdmin } from "../middleware/adminAuth.middleware.js";
import { upload } from "../middleware/upload.middleware.js";
import {
  createTicket,
  getMyTickets,
  getOpenCount,
  getAllTickets,
  resolveTicket,
} from "../controllers/support.controller.js";

const router = express.Router();

// User routes
router.post("/", protect, (req, res, next) => {
  upload.single("screenshot")(req, res, (err) => {
    if (err?.code === "LIMIT_FILE_SIZE") {
      return res.status(413).json({ error: "Screenshot must be under 5 MB." });
    }
    if (err) return next(err);
    next();
  });
}, createTicket);
router.get("/mine", protect, getMyTickets);

// Admin routes
router.get("/open-count", verifyAdmin, getOpenCount);
router.get("/", verifyAdmin, getAllTickets);
router.patch("/:id/resolve", verifyAdmin, resolveTicket);

export default router;
