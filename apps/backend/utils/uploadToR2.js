import getR2Client from "../config/r2Client.js";
import { PutObjectCommand } from "@aws-sdk/client-s3";
import crypto from "crypto";
import path from "path";

async function uploadToR2({ buffer, mimetype, originalName, folder }) {
  const r2 = getR2Client();
  const ext = path.extname(originalName);
  const key = `${folder}/${Date.now()}-${crypto.randomBytes(6).toString("hex")}${ext}`;

  await r2.send(
    new PutObjectCommand({
      Bucket: process.env.R2_BUCKET_NAME,
      Key: key,
      Body: buffer,
      ContentType: mimetype,
    }),
  );

  return `${process.env.R2_PUBLIC_BASE_URL}/${key}`;
}

export { uploadToR2 };
export default uploadToR2;
