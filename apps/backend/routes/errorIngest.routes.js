import express from "express";
import { rateLimit } from "../middleware/rateLimit.js";
import { ingestClientError } from "../controllers/errorIngestController.js";

export const clientErrorRouter = express.Router();
clientErrorRouter.post("/", rateLimit({ windowMs: 60_000, max: 30 }), ingestClientError);
