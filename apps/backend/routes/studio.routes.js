import express from "express";
import protect from "../middleware/auth.middleware.js";
import {
  createStudio,
  deleteStudio,
  getMyStudio,
  updateStudio,
  inviteMember,
  getMembers,
  updateMemberRole,
  removeMember,
  cancelInvite,
  leaveStudio,
  getMyInvites,
  getInviteInfo,
  acceptInvite,
  declineInvite,
} from "../controllers/studio.controller.js";
const router = express.Router();

// Studio CRUD
router.post("/", protect, createStudio);
router.get("/", protect, getMyStudio);
router.patch("/", protect, updateStudio);
router.delete("/:studioId", protect, deleteStudio);

// Team management (admin only operations enforced in controller)
router.post("/invite", protect, inviteMember);
router.get("/members", protect, getMembers);
router.patch("/members/:userId/role", protect, updateMemberRole);
router.delete("/members/:userId", protect, removeMember);
router.delete("/invites/:inviteId", protect, cancelInvite);

// Leave / dissolve studio
router.post("/leave", protect, leaveStudio);

// Invitee routes
router.get("/invite/info", getInviteInfo);
router.get("/my-invites", protect, getMyInvites);
router.post("/invite/accept", protect, acceptInvite);
router.post("/invite/decline", protect, declineInvite);

export default router;
