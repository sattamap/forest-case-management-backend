import { Router } from "express";

import { protect } from "../middleware/auth.middleware.js";

import {
  createCaseController,
  getMyCasesController,
  getCaseHistoryController,
  getCaseByIdController,
  updateCaseDraftController,
  submitCaseController,
  startCaseReviewController,
  returnCaseForCorrectionController,
} from "../controllers/case.controller.js";

import { authorize } from "../middleware/role.middleware.js";
import { USER_ROLES } from "../types/user.types.js";

const router = Router();

// All case routes require authentication.
router.use(protect);

// Create a POR draft.
router.post("/", createCaseController);

// Retrieve the logged-in user's cases.
router.get("/my-cases", getMyCasesController);

router.get("/:id/history", getCaseHistoryController);

// Retrieve one case.
router.get("/:id", getCaseByIdController);

router.patch("/:id", updateCaseDraftController);
router.patch("/:id/submit", submitCaseController);
// Only Moderators can start a review or return a POR.
router.patch(
  "/:id/review/start",
  authorize(USER_ROLES.MODERATOR),
  startCaseReviewController,
);

router.patch(
  "/:id/review/return",
  authorize(USER_ROLES.MODERATOR),
  returnCaseForCorrectionController,
);

export default router;
