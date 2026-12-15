import type { Request, Response } from "express";

import User from "../models/User.model.js";
import { uploadSignatureToImgBB } from "../services/signature.service.js";

// Verify the actual image file signature (magic bytes).
const isValidImage = (buffer: Buffer): boolean => {
  // JPEG
  const isJpeg =
    buffer.length >= 3 &&
    buffer[0] === 0xff &&
    buffer[1] === 0xd8 &&
    buffer[2] === 0xff;

  // PNG
  const isPng =
    buffer.length >= 8 &&
    buffer
      .subarray(0, 8)
      .equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));

  // WebP
  const isWebp =
    buffer.length >= 12 &&
    buffer.toString("ascii", 0, 4) === "RIFF" &&
    buffer.toString("ascii", 8, 12) === "WEBP";

  return isJpeg || isPng || isWebp;
};

export const uploadMySignatureController = async (
  req: Request,
  res: Response,
): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({
        success: false,
        message: "Authentication required.",
      });
      return;
    }

    if (!req.file) {
      res.status(400).json({
        success: false,
        message: "Please select a signature image.",
      });
      return;
    }

    const designation =
      typeof req.body.designation === "string"
        ? req.body.designation.trim()
        : "";

    if (designation.length < 2 || designation.length > 150) {
      res.status(400).json({
        success: false,
        message: "Designation must be between 2 and 150 characters.",
      });
      return;
    }

    if (!isValidImage(req.file.buffer)) {
      res.status(400).json({
        success: false,
        message: "The uploaded file is not a valid JPG, PNG or WebP image.",
      });
      return;
    }

    const user = await User.findById(req.user.id).select(
      "+signatureProfile.deleteUrl",
    );

    if (!user || !user.isActive) {
      res.status(404).json({
        success: false,
        message: "User account not found or inactive.",
      });
      return;
    }

    // Upload the new image to ImgBB.
    const uploadedImage = await uploadSignatureToImgBB(req.file.buffer);

    const previousDeleteUrl = user.signatureProfile?.deleteUrl;

    // Save the new signature profile.
    user.signatureProfile = {
      imageUrl: uploadedImage.imageUrl,
      storagePath: uploadedImage.imageId,
      deleteUrl: uploadedImage.deleteUrl,
      designation,
    };

    await user.save();

    // Delete the previous ImgBB image only after the new profile is saved.
    // Failure to delete the old image must not invalidate the new signature.
    if (previousDeleteUrl) {
      try {
        const deleteUrl = new URL(previousDeleteUrl);

        if (
          deleteUrl.protocol === "https:" &&
          deleteUrl.hostname === "ibb.co"
        ) {
          await fetch(deleteUrl.toString());
        }
      } catch {
        // The new signature is already saved.
      }
    }

    res.status(200).json({
      success: true,
      message: "Signature uploaded successfully.",
      signatureProfile: {
        imageUrl: user.signatureProfile.imageUrl,
        designation: user.signatureProfile.designation,
      },
    });
  } catch (error) {
    console.error("Signature upload error:", error);

    res.status(500).json({
      success: false,
      message: "Unable to upload signature. Please try again.",
    });
  }
};

export const getMySignatureController = async (
  req: Request,
  res: Response,
): Promise<void> => {
  try {
    if (!req.user) {
      res.status(401).json({
        success: false,
        message: "Authentication required.",
      });
      return;
    }

    const user = await User.findById(req.user.id).select("signatureProfile");

    if (!user) {
      res.status(404).json({
        success: false,
        message: "User account not found.",
      });
      return;
    }

    res.status(200).json({
      success: true,
      signatureProfile: user.signatureProfile
        ? {
            imageUrl: user.signatureProfile.imageUrl,
            designation: user.signatureProfile.designation,
          }
        : null,
    });
  } catch (error) {
    console.error("Get signature error:", error);

    res.status(500).json({
      success: false,
      message: "Unable to retrieve signature profile.",
    });
  }
};
