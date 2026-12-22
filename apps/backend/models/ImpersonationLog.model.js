import mongoose from "mongoose";

const impersonationLogSchema = new mongoose.Schema(
  {
    adminId: { type: mongoose.Schema.Types.ObjectId, ref: "Admin", required: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    adminEmail: { type: String },
    userEmail: { type: String },
    startedAt: { type: Date, default: Date.now },
  },
  { timestamps: true },
);

impersonationLogSchema.index({ adminId: 1 });
impersonationLogSchema.index({ userId: 1 });
impersonationLogSchema.index({ startedAt: -1 });

export default mongoose.model("ImpersonationLog", impersonationLogSchema);
