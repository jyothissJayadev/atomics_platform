import mongoose from "mongoose";

const studioMemberSchema = new mongoose.Schema(
  {
    studioId: { type: mongoose.Schema.Types.ObjectId, ref: "Studio", required: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    role: { type: String, enum: ["admin", "designer", "viewer"], required: true },
    status: { type: String, enum: ["active", "suspended"], default: "active" },
    invitedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
  },
  { timestamps: true }
);

studioMemberSchema.index({ studioId: 1, userId: 1 }, { unique: true });
studioMemberSchema.index({ userId: 1 });

export default mongoose.model("StudioMember", studioMemberSchema);
