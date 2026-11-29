import { Router } from "express";

import { protect } from "../middleware/auth.middleware.js";

import {
  createCaseController,
  getMyCasesController,
  getCaseByIdController,
  updateCaseDraftController,
  submitCaseController,
} from "../controllers/case.controller.js";

const router = Router();

// All case routes require authentication.
router.use(protect);

// Create a POR draft.
router.post("/", createCaseController);

// Retrieve the logged-in user's cases.
router.get("/my-cases", getMyCasesController);

// Retrieve one case.
router.get("/:id", getCaseByIdController);

router.patch("/:id", updateCaseDraftController);
router.patch("/:id/submit", submitCaseController);

export default router;
