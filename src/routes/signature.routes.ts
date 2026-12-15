import { Router } from "express";

import {
  getMySignatureController,
  uploadMySignatureController,
} from "../controllers/signature.controller.js";
import { protect } from "../middleware/auth.middleware.js";
import { authorize } from "../middleware/role.middleware.js";
import { uploadSignature } from "../middleware/signature-upload.middleware.js";
import { USER_ROLES } from "../types/user.types.js";

const router = Router();

// Only authenticated Moderators and Admins can manage their signatures.
router.post(
  "/me",
  protect,
  authorize(USER_ROLES.MODERATOR, USER_ROLES.ADMIN),
  uploadSignature,
  uploadMySignatureController,
);

router.get(
  "/me",
  protect,
  authorize(USER_ROLES.MODERATOR, USER_ROLES.ADMIN),
  getMySignatureController,
);

export default router;
