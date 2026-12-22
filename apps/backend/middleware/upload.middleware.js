import multer from "multer";

/* =====================================================
   BASE UPLOAD — images only (used by inspiration, etc.)
===================================================== */
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 }, // 5 MB
  fileFilter(req, file, cb) {
    const allowed = ["image/png", "image/jpeg", "image/jpg", "image/webp"];
    if (!allowed.includes(file.mimetype)) {
      return cb(new Error("Only image files are allowed"), false);
    }
    cb(null, true);
  },
});

/* =====================================================
   TASK ATTACHMENT UPLOAD — any file type, up to 25 MB
===================================================== */

export { upload };
