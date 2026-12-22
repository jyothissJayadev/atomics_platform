import mongoose from "mongoose";

const studioSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    slug: { type: String, unique: true, lowercase: true, trim: true },
    deletionStartedAt: Date,
    logo: { type: String, default: null },
    ownerId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
  },
  { timestamps: true }
);

studioSchema.index({ ownerId: 1 });

export default mongoose.model("Studio", studioSchema);
