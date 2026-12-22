import Studio from "../models/Studio.js";
import StudioMember from "../models/StudioMember.js";
import Invitation from "../models/Invitation.model.js";
import { Connection, Contact, Event, Message } from "../models/WhatsApp.js";
import Payment from "../models/Payment.js";
import Plan from "../models/Plan.js";
import { decryptToken, graph, problem, withStudioLock } from "../services/metaWhatsApp.js";
import User from "../models/User.js";
import { checkTeamMemberLimit } from "../services/plan.service.js";

// ─── HELPERS ─────────────────────────────────────────────────────────────────

function generateSlug(name) {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .substring(0, 60);
}

async function getAdminMembership(userId) {
  return StudioMember.findOne({ userId, role: "admin", status: "active" }).lean();
}

// ─── CREATE STUDIO ────────────────────────────────────────────────────────────

export async function createStudio(req, res, next) {
  try {
    const userId = req.user.id;
    const { name } = req.body;
    if (!name?.trim()) return res.status(400).json({ error: "Studio name is required" });

    const existing = await StudioMember.findOne({ userId });
    if (existing) return res.status(409).json({ error: "You are already in a studio" });

    let slug = generateSlug(name.trim());
    const slugTaken = await Studio.findOne({ slug });
    if (slugTaken) slug = `${slug}-${Math.random().toString(36).substring(2, 6)}`;

    const studio = await Studio.create({ name: name.trim(), slug, ownerId: userId });

    await StudioMember.create({
      studioId: studio._id,
      userId,
      role: "admin",
      status: "active",
      invitedBy: null,
    });

    res.status(201).json({ success: true, studio, role: "admin" });
  } catch (err) {
    next(err);
  }
}

// ─── GET MY STUDIO ────────────────────────────────────────────────────────────

export async function getMyStudio(req, res, next) {
  try {
    const membership = await StudioMember.findOne({
      userId: req.user.id,
      status: "active",
    })
      .populate("studioId")
      .lean();

    if (!membership) return res.json({ studio: null });

    const [memberCount, adminCount] = await Promise.all([
      StudioMember.countDocuments({ studioId: membership.studioId._id, status: "active" }),
      StudioMember.countDocuments({ studioId: membership.studioId._id, role: "admin", status: "active" }),
    ]);

    res.json({
      studio: membership.studioId,
      role: membership.role,
      isOwner: String(membership.studioId.ownerId) === req.user.id,
      memberCount,
      adminCount,
    });
  } catch (err) {
    next(err);
  }
}

// ─── UPDATE STUDIO ────────────────────────────────────────────────────────────

export async function updateStudio(req, res, next) {
  try {
    const adminMembership = await getAdminMembership(req.user.id);
    if (!adminMembership) return res.status(403).json({ error: "Studio admin access required" });

    const { name, logo } = req.body;
    const updates = {};
    if (name?.trim()) updates.name = name.trim();
    if (logo !== undefined) updates.logo = logo;

    if (Object.keys(updates).length === 0) {
      return res.status(400).json({ error: "No valid fields to update" });
    }

    const studio = await Studio.findByIdAndUpdate(
      adminMembership.studioId,
      { $set: updates },
      { new: true }
    ).lean();

    res.json({ success: true, studio });
  } catch (err) {
    next(err);
  }
}

// ─── INVITE MEMBER ────────────────────────────────────────────────────────────

export async function inviteMember(req, res, next) {
  try {
    const { toEmail, role = "designer" } = req.body;
    if (typeof toEmail !== "string" || !toEmail.trim()) return res.status(400).json({ error: "toEmail is required" });
    if (!["admin", "designer", "viewer"].includes(role)) {
      return res.status(400).json({ error: "Role must be admin, designer, or viewer" });
    }

    const adminMembership = await getAdminMembership(req.user.id);
    if (!adminMembership) return res.status(403).json({ error: "Studio admin access required" });

    const studioId = adminMembership.studioId;
    const studio = await Studio.findById(studioId).lean();

    // Enforce team member limit before sending an invite
    const limitCheck = await checkTeamMemberLimit(studioId, studio.ownerId);
    if (!limitCheck.allowed) {
      return res.status(403).json({
        error: limitCheck.reason,
        code: "PLAN_LIMIT_REACHED",
        limit: limitCheck.limit,
        used: limitCheck.used,
        tier: limitCheck.tier,
        upgradeRequired: true,
      });
    }

    // Require the invitee to have a Velocity account
    const targetUser = await User.findOne({ email: toEmail.trim().toLowerCase() }).select("_id").lean();
    if (!targetUser) {
      return res.status(404).json({
        error: "No account found with this email. They need to sign up first.",
      });
    }

    // Check invitee isn't already a member
    const alreadyMember = await StudioMember.findOne({ studioId, userId: targetUser._id });
    if (alreadyMember) {
      return res.status(409).json({ error: "This person is already a studio member" });
    }

    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

    const invite = await Invitation.create({
      fromUser: req.user.id,
      toEmail: toEmail.trim().toLowerCase(),
      toUserId: targetUser._id,
      studioId,
      role,
      expiresAt,
    });

    res.status(201).json({
      success: true,
      invite: {
        _id: invite._id,
        toEmail: invite.toEmail,
        role,
        status: "pending",
        createdAt: invite.createdAt,
        expiresAt: invite.expiresAt,
      },
    });
  } catch (err) {
    if (err.code === 11000) {
      return res.status(409).json({ error: "An invite is already pending for this person" });
    }
    next(err);
  }
}

// ─── GET MEMBERS ─────────────────────────────────────────────────────────────

export async function getMembers(req, res, next) {
  try {
    const membership = await StudioMember.findOne({
      userId: req.user.id,
      status: "active",
    }).lean();
    if (!membership) return res.status(403).json({ error: "Not a studio member" });

    const studioId = membership.studioId;

    const members = await StudioMember.find({ studioId, status: "active" })
      .populate("userId", "name email avatar")
      .populate("invitedBy", "name email")
      .sort({ createdAt: 1 })
      .lean();

    // Pending invites — admin only
    let pendingInvites = [];
    if (membership.role === "admin") {
      pendingInvites = await Invitation.find({ studioId, status: "pending" })
        .select("toEmail role createdAt expiresAt")
        .sort({ createdAt: -1 })
        .lean();
    }

    res.json({ success: true, members, pendingInvites });
  } catch (err) {
    next(err);
  }
}

// ─── UPDATE MEMBER ROLE ───────────────────────────────────────────────────────

export async function updateMemberRole(req, res, next) {
  try {
    const { role } = req.body;
    if (!["admin", "designer", "viewer"].includes(role)) {
      return res.status(400).json({ error: "Role must be admin, designer, or viewer" });
    }

    const adminMembership = await getAdminMembership(req.user.id);
    if (!adminMembership) return res.status(403).json({ error: "Studio admin access required" });

    if (req.params.userId === req.user.id) {
      return res.status(400).json({ error: "Cannot change your own role" });
    }

    const studio = await Studio.findById(adminMembership.studioId).select("ownerId").lean();
    if (String(studio.ownerId) === req.params.userId) {
      return res.status(400).json({ error: "Cannot change the studio owner's role" });
    }

    const member = await StudioMember.findOneAndUpdate(
      { studioId: adminMembership.studioId, userId: req.params.userId },
      { $set: { role } },
      { new: true }
    ).lean();
    if (!member) return res.status(404).json({ error: "Member not found" });

    res.json({ success: true, member });
  } catch (err) {
    next(err);
  }
}

// ─── REMOVE MEMBER ────────────────────────────────────────────────────────────

export async function removeMember(req, res, next) {
  try {
    const adminMembership = await getAdminMembership(req.user.id);
    if (!adminMembership) return res.status(403).json({ error: "Studio admin access required" });

    if (req.params.userId === req.user.id) {
      return res.status(400).json({ error: "Cannot remove yourself from the studio" });
    }

    const studio = await Studio.findById(adminMembership.studioId).select("ownerId").lean();
    if (String(studio.ownerId) === req.params.userId) {
      return res.status(400).json({ error: "Cannot remove the studio owner" });
    }

    const result = await StudioMember.findOneAndDelete({
      studioId: adminMembership.studioId,
      userId: req.params.userId,
    });
    if (!result) return res.status(404).json({ error: "Member not found" });

    res.json({ success: true });
  } catch (err) {
    next(err);
  }
}

// ─── CANCEL INVITE ────────────────────────────────────────────────────────────

export async function cancelInvite(req, res, next) {
  try {
    const adminMembership = await getAdminMembership(req.user.id);
    if (!adminMembership) return res.status(403).json({ error: "Studio admin access required" });

    const invite = await Invitation.findOne({
      _id: req.params.inviteId,
      studioId: adminMembership.studioId,
      status: "pending",
    });
    if (!invite) return res.status(404).json({ error: "Invite not found" });

    await invite.deleteOne();
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
}

// ─── GET INVITE INFO (public) ─────────────────────────────────────────────────

export async function getInviteInfo(req, res, next) {
  try {
    const { token } = req.query;
    if (typeof token !== "string" || !token) return res.status(400).json({ error: "Token required" });

    const invite = await Invitation.findOne({ token, status: "pending" })
      .populate("studioId", "name logo")
      .populate("fromUser", "name avatar")
      .lean();

    if (!invite) return res.status(404).json({ error: "Invite not found or already used" });
    if (new Date(invite.expiresAt) < new Date()) {
      return res.status(410).json({ error: "This invite link has expired" });
    }

    res.json({
      success: true,
      invite: {
        _id: invite._id,
        toEmail: invite.toEmail,
        role: invite.role,
        studio: invite.studioId,
        invitedBy: invite.fromUser,
        expiresAt: invite.expiresAt,
      },
    });
  } catch (err) {
    next(err);
  }
}

// ─── LEAVE STUDIO ─────────────────────────────────────────────────────────────

async function removeWorkspace(studio, { rejectWhatsApp = false } = {}) {
  const studioId = studio._id;
  return withStudioLock(studioId, async () => {
    const connection = await Connection.findOne({ studioId }).select("+token");
    if (rejectWhatsApp && connection) {
      throw problem(409, "Use Delete workspace to confirm removal of the workspace and its WhatsApp data");
    }
    await Studio.updateOne({ _id: studioId, deletionStartedAt: null }, { deletionStartedAt: new Date() });
    if (connection?.token && connection.status !== "disconnected") {
      await Connection.updateOne({ _id: connection.id }, { status: "deleting", agentEnabled: false });
      try {
        await graph(`${connection.wabaId}/subscribed_apps`, {
          token: decryptToken(connection.token), method: "DELETE",
        });
      } catch (error) {
        if (error.metaCode !== 190) console.warn("Meta unsubscribe failed during workspace deletion", error.metaCode || error.statusCode || "unknown");
      }
      await Connection.updateOne({ _id: connection.id }, { $unset: { token: 1 } });
    }
    await Promise.all([
      Event.deleteMany({ studioId }), Message.deleteMany({ studioId }), Contact.deleteMany({ studioId }),
      Invitation.deleteMany({ studioId }),
      Plan.updateMany({ studioId }, { $unset: { studioId: 1 } }),
      Payment.updateMany({ studioId }, { $unset: { studioId: 1 } }),
    ]);
    await Connection.deleteMany({ studioId });
    await StudioMember.deleteMany({ studioId });
    await Studio.deleteOne({ _id: studioId });
  });
}

export async function deleteStudio(req, res) {
  if (req.user.impersonating) throw problem(403, "Only the workspace owner may delete the workspace");
  if (!/^[0-9a-f]{24}$/i.test(req.params.studioId)) throw problem(400, "Invalid workspace");
  const studio = await Studio.findOne({ _id: req.params.studioId, ownerId: req.user.id });
  if (!studio) throw problem(404, "Workspace not found");
  if (req.body.confirmation !== studio.name) throw problem(400, "Type the workspace name to confirm deletion");
  await removeWorkspace(studio);
  res.json({ success: true });
}

export async function leaveStudio(req, res, next) {
  try {
    const membership = await StudioMember.findOne({ userId: req.user.id, status: "active" }).lean();
    if (!membership) return res.status(403).json({ error: "You are not a studio member" });

    const studioId = membership.studioId;
    const studio = await Studio.findById(studioId).lean();
    if (!studio) return res.status(404).json({ error: "Studio not found" });

    const adminCount = await StudioMember.countDocuments({ studioId, role: "admin", status: "active" });
    const isLastAdmin = membership.role === "admin" && adminCount === 1;

    if (isLastAdmin) {
      if (req.user.impersonating || String(studio.ownerId) !== req.user.id) {
        throw problem(403, "Only the workspace owner may dissolve the workspace");
      }
      await removeWorkspace(studio, { rejectWhatsApp: true });
      return res.json({ success: true, action: "dissolved", studioName: studio.name });
    }

    // Not the last admin — just remove this membership
    await StudioMember.findByIdAndDelete(membership._id);
    res.json({ success: true, action: "left", studioName: studio.name });
  } catch (err) {
    next(err);
  }
}

// ─── GET MY INVITES (in-app invites for the current user) ────────────────────

export async function getMyInvites(req, res, next) {
  try {
    const invites = await Invitation.find({ toUserId: req.user.id, status: "pending", expiresAt: { $gt: new Date() } })
      .populate("studioId", "name logo slug")
      .populate("fromUser", "name avatar")
      .sort({ createdAt: -1 })
      .lean();

    res.json({ success: true, invites });
  } catch (err) {
    next(err);
  }
}

// ─── ACCEPT INVITE (in-app flow — by inviteId) ───────────────────────────────

export async function acceptInvite(req, res, next) {
  try {
    const { inviteId, token } = req.body;
    if (!inviteId && typeof token !== "string") {
      return res.status(400).json({ error: "inviteId or token is required" });
    }

    const invite = await Invitation.findOne(inviteId
      ? { _id: inviteId, toUserId: req.user.id, status: "pending" }
      : { token, status: "pending" });
    if (invite && !inviteId) {
      const user = await User.findById(req.user.id).select("email").lean();
      if (user?.email !== invite.toEmail || (invite.toUserId && String(invite.toUserId) !== req.user.id)) {
        return res.status(403).json({ error: "This invite was sent to a different email" });
      }
    }
    if (!invite) return res.status(404).json({ error: "Invite not found or already used" });
    if (new Date(invite.expiresAt) < new Date()) {
      return res.status(410).json({ error: "This invite has expired" });
    }

    // Already a member — consume invite and return gracefully
    const existing = await StudioMember.findOne({ studioId: invite.studioId, userId: req.user.id });
    if (existing) {
      invite.status = "accepted";
      await invite.save();
      const studio = await Studio.findById(invite.studioId).select("name slug logo ownerId").lean();
      return res.json({ success: true, studio, role: existing.role, alreadyMember: true });
    }

    await StudioMember.create({
      studioId: invite.studioId,
      userId: req.user.id,
      role: invite.role,
      status: "active",
      invitedBy: invite.fromUser,
    });

    invite.status = "accepted";
    await invite.save();

    const studio = await Studio.findById(invite.studioId).select("name slug logo ownerId").lean();
    res.json({ success: true, studio, role: invite.role });
  } catch (err) {
    next(err);
  }
}

// ─── DECLINE INVITE ───────────────────────────────────────────────────────────

export async function declineInvite(req, res, next) {
  try {
    const { inviteId, token } = req.body;
    if (!inviteId && typeof token !== "string") {
      return res.status(400).json({ error: "inviteId or token is required" });
    }

    const invite = await Invitation.findOne(inviteId
      ? { _id: inviteId, toUserId: req.user.id, status: "pending" }
      : { token, status: "pending" });
    if (invite && !inviteId) {
      const user = await User.findById(req.user.id).select("email").lean();
      if (user?.email !== invite.toEmail || (invite.toUserId && String(invite.toUserId) !== req.user.id)) {
        return res.status(403).json({ error: "This invite was sent to a different email" });
      }
    }
    if (!invite) return res.status(404).json({ error: "Invite not found" });

    invite.status = "declined";
    await invite.save();

    res.json({ success: true });
  } catch (err) {
    next(err);
  }
}
