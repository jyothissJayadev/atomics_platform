import ErrorLog from "../../models/ops/ErrorLog.model.js";

// The admin "Failure Center" (/app/failure) reads these. Errors are written
// by services/errorService.js from four sources: the Node global error
// handler + process crash handlers (service "backend") and the two React apps
// via POST /api/client-errors (services "frontend" / "admin").

const SINCE_MS = {
  "24h": 24 * 60 * 60 * 1000,
  "7d": 7 * 24 * 60 * 60 * 1000,
  "30d": 30 * 24 * 60 * 60 * 1000,
};

export async function listErrors(req, res, next) {
  try {
    const {
      service,
      severity,
      status,
      q,
      since = "7d",
      page = "1",
      limit = "50",
      sortBy = "lastSeen",
      sortOrder = "desc",
    } = req.query;

    const filter = {};
    if (service && ["backend", "brain", "frontend", "admin"].includes(service)) filter.service = service;
    if (severity && ["critical", "error", "warning"].includes(severity)) filter.severity = severity;
    if (status && ["unresolved", "investigating", "resolved", "ignored"].includes(status)) filter.status = status;
    if (SINCE_MS[since]) filter.lastSeen = { $gte: new Date(Date.now() - SINCE_MS[since]) };
    if (q && q.trim()) {
      const rx = new RegExp(q.trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
      filter.$or = [{ message: rx }, { errorName: rx }, { "samples.path": rx }];
    }

    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const perPage = Math.min(100, Math.max(1, parseInt(limit, 10) || 50));

    const allowedSortFields = ["lastSeen", "firstSeen", "occurrences", "severity", "status", "errorName", "service"];
    const sortField = allowedSortFields.includes(sortBy) ? sortBy : "lastSeen";
    const sortDir = sortOrder === "asc" ? 1 : -1;
    const sortObj = { [sortField]: sortDir };

    const [items, total] = await Promise.all([
      ErrorLog.find(filter)
        .sort(sortObj)
        .skip((pageNum - 1) * perPage)
        .limit(perPage)
        .select("-samples")
        .lean(),
      ErrorLog.countDocuments(filter),
    ]);

    res.json({
      items,
      total,
      page: pageNum,
      perPage,
      pages: Math.ceil(total / perPage),
      retentionDays: ErrorLog.RETENTION_DAYS,
    });
  } catch (err) {
    next(err);
  }
}

export async function getErrorDetail(req, res, next) {
  try {
    const doc = await ErrorLog.findById(req.params.id).lean();
    if (!doc) return res.status(404).json({ error: "Error not found (it may have been purged)." });
    res.json(doc);
  } catch (err) {
    next(err);
  }
}

export async function updateError(req, res, next) {
  try {
    const { status, note } = req.body || {};
    const update = {};
    if (status) {
      if (!["unresolved", "investigating", "resolved", "ignored"].includes(status)) {
        return res.status(400).json({ error: "Invalid status." });
      }
      update.status = status;
      if (status === "resolved") {
        update.resolvedBy = req.admin?.name || req.admin?.email || "admin";
        update.resolvedAt = new Date();
      } else {
        update.resolvedAt = null;
      }
    }
    if (typeof note === "string") update.note = note.slice(0, 2000);

    const doc = await ErrorLog.findByIdAndUpdate(req.params.id, update, { new: true }).lean();
    if (!doc) return res.status(404).json({ error: "Error not found." });
    res.json(doc);
  } catch (err) {
    next(err);
  }
}

export async function updateErrorsBatch(req, res, next) {
  try {
    const { ids, status, note } = req.body || {};
    if (!Array.isArray(ids) || ids.length === 0) {
      return res.status(400).json({ error: "No error IDs provided." });
    }

    const update = {};
    if (status) {
      if (!["unresolved", "investigating", "resolved", "ignored"].includes(status)) {
        return res.status(400).json({ error: "Invalid status." });
      }
      update.status = status;
      if (status === "resolved") {
        update.resolvedBy = req.admin?.name || req.admin?.email || "admin";
        update.resolvedAt = new Date();
      } else {
        update.resolvedAt = null;
      }
    }
    if (typeof note === "string") update.note = note.slice(0, 2000);

    const result = await ErrorLog.updateMany(
      { _id: { $in: ids } },
      { $set: update }
    );

    res.json({
      success: true,
      matchedCount: result.matchedCount,
      modifiedCount: result.modifiedCount,
      status: update.status || null,
    });
  } catch (err) {
    next(err);
  }
}

export async function getErrorStats(req, res, next) {
  try {
    const { since = "24h" } = req.query;
    const window = SINCE_MS[since] || SINCE_MS["24h"];
    const match = { lastSeen: { $gte: new Date(Date.now() - window) } };

    const [byStatus, bySeverity, byService, totalOccurrences] = await Promise.all([
      ErrorLog.aggregate([{ $match: match }, { $group: { _id: "$status", n: { $sum: 1 } } }]),
      ErrorLog.aggregate([{ $match: match }, { $group: { _id: "$severity", n: { $sum: 1 } } }]),
      ErrorLog.aggregate([{ $match: match }, { $group: { _id: "$service", n: { $sum: 1 } } }]),
      ErrorLog.aggregate([{ $match: match }, { $group: { _id: null, n: { $sum: "$occurrences" } } }]),
    ]);

    const asMap = (rows) => Object.fromEntries(rows.map((r) => [r._id || "unknown", r.n]));

    res.json({
      since,
      groups: byStatus.reduce((a, r) => a + r.n, 0),
      occurrences: totalOccurrences[0]?.n || 0,
      byStatus: asMap(byStatus),
      bySeverity: asMap(bySeverity),
      byService: asMap(byService),
    });
  } catch (err) {
    next(err);
  }
}
