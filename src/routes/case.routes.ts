import { Router } from "express";

import { protect } from "../middleware/auth.middleware.js";
import { authorize } from "../middleware/role.middleware.js";

import {
  createCaseController,
  getMyCasesController,
  getCaseHistoryController,
  getCaseByIdController,
  updateCaseDraftController,
  submitCaseController,
  startCaseReviewController,
  forwardCaseToNextLevelController,
  returnCaseForCorrectionController,
  completeAdministrativeReviewController,
  forwardForOfficialApprovalController,
  reopenCaseController,
  saveCaseForwardingMemoController,
} from "../controllers/case.controller.js";

import { USER_ROLES } from "../types/user.types.js";

const router = Router();

// All case routes require authentication.
router.use(protect);

// Create a POR draft.
router.post("/", authorize(USER_ROLES.DATA_ENTRY), createCaseController);

// Retrieve cases accessible to the logged-in user.
router.get("/my-cases", getMyCasesController);

// Retrieve case activity history.
router.get("/:id/history", getCaseHistoryController);

// Retrieve one case.
router.get("/:id", getCaseByIdController);

// Update a POR draft or a returned POR assigned to its creator.
router.patch(
  "/:id",
  authorize(USER_ROLES.DATA_ENTRY),
  updateCaseDraftController,
);

// Submit or resubmit a POR.
router.patch(
  "/:id/submit",
  authorize(USER_ROLES.DATA_ENTRY),
  submitCaseController,
);

// Start review at the assigned review level.
router.patch(
  "/:id/review/start",
  authorize(USER_ROLES.MODERATOR, USER_ROLES.ADMIN, USER_ROLES.SUPER_ADMIN),
  startCaseReviewController,
);

// Forward from Moderator to Admin, or Admin to Super Admin.
router.patch(
  "/:id/review/forward",
  authorize(USER_ROLES.MODERATOR, USER_ROLES.ADMIN),
  forwardCaseToNextLevelController,
);

// Return a POR for correction at the appropriate hierarchy level.
router.patch(
  "/:id/review/return",
  authorize(USER_ROLES.MODERATOR, USER_ROLES.ADMIN, USER_ROLES.SUPER_ADMIN),
  returnCaseForCorrectionController,
);

// Complete administrative review.
router.patch(
  "/:id/review/complete",
  authorize(USER_ROLES.SUPER_ADMIN),
  completeAdministrativeReviewController,
);

// Forward the case for official approval.
router.patch(
  "/:id/official-forward",
  authorize(USER_ROLES.SUPER_ADMIN),
  forwardForOfficialApprovalController,
);

// Reopen a completed case with a reason.
router.patch(
  "/:id/reopen",
  authorize(USER_ROLES.SUPER_ADMIN),
  reopenCaseController,
);

router.patch(
  "/:id/forwarding-memo",
  authorize(USER_ROLES.MODERATOR, USER_ROLES.ADMIN),
  saveCaseForwardingMemoController,
);

export default router;
