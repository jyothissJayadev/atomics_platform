import SupportTicket from "../models/SupportTicket.model.js";
import uploadToR2 from "../utils/uploadToR2.js";

// ─── USER: SUBMIT TICKET ──────────────────────────────────────────────────────
export async function createTicket(req, res, next) {
  try {
    const { description } = req.body;
    if (!description?.trim())
      return res.status(400).json({ error: "Description is required" });

    let screenshotUrl = null;
    if (req.file) {
      screenshotUrl = await uploadToR2({
        buffer: req.file.buffer,
        mimetype: req.file.mimetype,
        originalName: req.file.originalname,
        folder: "support",
      });
    }

    const ticket = await SupportTicket.create({
      userId: req.user.id,
      description: description.trim(),
      screenshotUrl,
    });

    const io = req.app.get("io");
    if (io) {
      io.emit("support:new", ticket);
    }

    res.status(201).json({ ticket });
  } catch (err) {
    next(err);
  }
}

// ─── USER: GET OWN TICKETS ────────────────────────────────────────────────────
export async function getMyTickets(req, res, next) {
  try {
    const tickets = await SupportTicket.find({ userId: req.user.id })
      .sort({ createdAt: -1 })
      .lean();
    res.json({ tickets });
  } catch (err) {
    next(err);
  }
}

// ─── ADMIN: OPEN TICKET COUNT ────────────────────────────────────────────────
export async function getOpenCount(req, res, next) {
  try {
    const count = await SupportTicket.countDocuments({ status: "open" });
    res.json({ count });
  } catch (err) {
    next(err);
  }
}

// ─── ADMIN: GET ALL TICKETS ───────────────────────────────────────────────────
export async function getAllTickets(req, res, next) {
  try {
    const { status } = req.query;
    const filter = status ? { status } : {};
    const tickets = await SupportTicket.find(filter)
      .populate("userId", "name email avatar")
      .sort({ createdAt: -1 })
      .lean();
    res.json({ tickets });
  } catch (err) {
    next(err);
  }
}

// ─── ADMIN: RESOLVE TICKET ────────────────────────────────────────────────────
export async function resolveTicket(req, res, next) {
  try {
    const ticket = await SupportTicket.findById(req.params.id);
    if (!ticket) return res.status(404).json({ error: "Ticket not found" });
    if (ticket.status === "resolved")
      return res.status(400).json({ error: "Already resolved" });

    ticket.status = "resolved";
    ticket.resolvedAt = new Date();
    await ticket.save();

    res.json({ ticket });
  } catch (err) {
    next(err);
  }
}
