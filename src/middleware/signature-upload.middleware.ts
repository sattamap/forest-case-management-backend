
import multer from "multer";
import type { Request } from "express";

const allowedMimeTypes = [
  "image/jpeg",
  "image/png",
  "image/webp",
];

const storage = multer.memoryStorage();

export const uploadSignature = multer({
  storage,
  limits: {
    fileSize: 2 * 1024 * 1024, // 2 MB
    files: 1,
  },
  fileFilter: (
    _req: Request,
    file: Express.Multer.File,
    callback
  ) => {
    if (!allowedMimeTypes.includes(file.mimetype)) {
      callback(
        new Error("Only JPG, PNG and WebP signature images are allowed.")
      );
      return;
    }

    callback(null, true);
  },
}).single("signature");
