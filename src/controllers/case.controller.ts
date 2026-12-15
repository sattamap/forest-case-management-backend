import type { Request, Response } from "express";

import {
  createCase,
  getMyCases,
  getCaseById,
  updateCaseDraft,
  submitCase,
  CaseServiceError,
  startCaseReview,
  forwardCaseToNextLevel,
  returnCaseForCorrection,
  completeAdministrativeReview,
  forwardForOfficialApproval,
  reopenCase,
  getCaseHistory,
  saveCaseForwardingMemo,
} from "../services/case.service.js";

import {
  forwardCaseSchema,
  workflowReturnCaseSchema,
  reopenCaseSchema,
  completeAdministrativeReviewSchema,
  forwardForOfficialApprovalSchema,
} from "../validators/case-workflow.validator.js";

/**
 * Shared helpers
 */
const getCaseId = (req: Request): string | null => {
  const id = req.params.id;
  return typeof id === "string" && id.length > 0 ? id : null;
};

const handleControllerError = (
  res: Response,
  error: unknown,
  fallbackMessage: string,
): void => {
  if (error instanceof CaseServiceError) {
    res.status(error.statusCode).json({
      success: false,
      message: error.message,
    });
    return;
  }

  res.status(500).json({
    success: false,
    message: fallbackMessage,
  });
};

/**
 * Create a new POR draft.
 * POST /api/cases
 */
export const createCaseController = async (
  req: Request,
  res: Response,
): Promise<void> => {
  try {
    if (!req.user) {
      res
        .status(401)
        .json({ success: false, message: "Authentication required." });
      return;
    }

    const newCase = await createCase(req.user.id, req.body);

    res.status(201).json({
      success: true,
      message: "POR draft created successfully.",
      data: newCase,
    });
  } catch (error) {
    handleControllerError(res, error, "Unable to create POR draft.");
  }
};

/**
 * Get cases accessible to the logged-in user.
 * GET /api/cases/my-cases
 */
export const getMyCasesController = async (
  req: Request,
  res: Response,
): Promise<void> => {
  try {
    if (!req.user) {
      res
        .status(401)
        .json({ success: false, message: "Authentication required." });
      return;
    }

    const cases = await getMyCases(req.user.id);

    res.status(200).json({
      success: true,
      count: cases.length,
      data: cases,
    });
  } catch (error) {
    handleControllerError(res, error, "Unable to retrieve cases.");
  }
};

/**
 * Get one case by ID.
 * GET /api/cases/:id
 */
export const getCaseByIdController = async (
  req: Request,
  res: Response,
): Promise<void> => {
  try {
    if (!req.user) {
      res
        .status(401)
        .json({ success: false, message: "Authentication required." });
      return;
    }

    const caseId = getCaseId(req);

    if (!caseId) {
      res.status(400).json({ success: false, message: "Case ID is required." });
      return;
    }

    const caseRecord = await getCaseById(caseId, req.user.id);

    res.status(200).json({
      success: true,
      data: caseRecord,
    });
  } catch (error) {
    handleControllerError(res, error, "Unable to retrieve case.");
  }
};

/**
 * Update an existing POR draft.
 * PATCH /api/cases/:id
 */
export const updateCaseDraftController = async (
  req: Request,
  res: Response,
): Promise<void> => {
  try {
    if (!req.user) {
      res
        .status(401)
        .json({ success: false, message: "Authentication required." });
      return;
    }

    const caseId = getCaseId(req);

    if (!caseId) {
      res.status(400).json({ success: false, message: "Case ID is required." });
      return;
    }

    const updatedCase = await updateCaseDraft(caseId, req.user.id, req.body);

    res.status(200).json({
      success: true,
      message: "POR draft updated successfully.",
      data: updatedCase,
    });
  } catch (error) {
    handleControllerError(res, error, "Unable to update POR draft.");
  }
};

/**
 * Submit or resubmit a POR case.
 * PATCH /api/cases/:id/submit
 */
export const submitCaseController = async (
  req: Request,
  res: Response,
): Promise<void> => {
  try {
    if (!req.user) {
      res
        .status(401)
        .json({ success: false, message: "Authentication required." });
      return;
    }

    const caseId = getCaseId(req);

    if (!caseId) {
      res.status(400).json({ success: false, message: "Case ID is required." });
      return;
    }

    const submittedCase = await submitCase(caseId, req.user.id);

    res.status(200).json({
      success: true,
      message: "POR case submitted successfully.",
      data: submittedCase,
    });
  } catch (error) {
    handleControllerError(res, error, "Unable to submit POR case.");
  }
};

/**
 * Start reviewing a submitted POR.
 * PATCH /api/cases/:id/review/start
 */
export const startCaseReviewController = async (
  req: Request,
  res: Response,
): Promise<void> => {
  try {
    if (!req.user) {
      res
        .status(401)
        .json({ success: false, message: "Authentication required." });
      return;
    }

    const caseId = getCaseId(req);

    if (!caseId) {
      res.status(400).json({ success: false, message: "Case ID is required." });
      return;
    }

    const updatedCase = await startCaseReview(caseId, req.user.id);

    res.status(200).json({
      success: true,
      message: "POR review started successfully.",
      data: updatedCase,
    });
  } catch (error) {
    handleControllerError(res, error, "Unable to start POR review.");
  }
};

/**
 * Save forwarding memo and capture reviewer signature.
 * PATCH /api/cases/:id/forwarding-memo
 */

/**
 * Save forwarding memo with or without digital signature.
 * PATCH /api/cases/:id/forwarding-memo
 */
export const saveCaseForwardingMemoController = async (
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

    const caseId = getCaseId(req);

    if (!caseId) {
      res.status(400).json({
        success: false,
        message: "Case ID is required.",
      });
      return;
    }

    const {
      target,
      memoNumber,
      memoDate,
      forwardingText,
      signingMethod,
    } = req.body;

    // Validate forwarding target.
    if (target !== "toForestConservator" && target !== "toMagistrate") {
      res.status(400).json({
        success: false,
        message: "Invalid forwarding memo target.",
      });
      return;
    }

    // Validate memo information.
    if (typeof memoNumber !== "string" || typeof memoDate !== "string") {
      res.status(400).json({
        success: false,
        message: "Memo number and date are required.",
      });
      return;
    }

    // Validate the editable forwarding paragraph.
    if (
      typeof forwardingText !== "string" ||
      !forwardingText.trim() ||
      forwardingText.trim().length > 3000
    ) {
      res.status(400).json({
        success: false,
        message: "A forwarding description is required (maximum 3000 characters).",
      });
      return;
    }

    // Validate signing method.
    if (signingMethod !== "digital" && signingMethod !== "physical_pending") {
      res.status(400).json({
        success: false,
        message: "Invalid signing method.",
      });
      return;
    }

    const updatedCase = await saveCaseForwardingMemo(
      caseId,
      req.user.id,
      target,
      memoNumber,
      memoDate,
      forwardingText,
      signingMethod,
    );

    res.status(200).json({
      success: true,
      message:
        signingMethod === "digital"
          ? "Forwarding memo and digital signature saved successfully."
          : "Forwarding memo saved. Physical signature is pending.",
      data: updatedCase,
    });
  } catch (error) {
    handleControllerError(res, error, "Unable to save forwarding memo.");
  }
};

/**
 * Forward a case to the next review level.
 * PATCH /api/cases/:id/review/forward
 */
export const forwardCaseToNextLevelController = async (
  req: Request,
  res: Response,
): Promise<void> => {
  try {
    if (!req.user) {
      res
        .status(401)
        .json({ success: false, message: "Authentication required." });
      return;
    }

    const caseId = getCaseId(req);

    if (!caseId) {
      res.status(400).json({ success: false, message: "Case ID is required." });
      return;
    }

    const parsed = forwardCaseSchema.safeParse(req.body);

    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: parsed.error.issues.map((issue) => issue.message).join(", "),
      });
      return;
    }

    // The editable forwarding paragraph must be saved with the workflow action.
    const forwardingText =
      typeof req.body?.forwardingText === "string"
        ? req.body.forwardingText.trim()
        : "";

    if (!forwardingText) {
      res.status(400).json({
        success: false,
        message: "Forwarding description is required.",
      });
      return;
    }

    const updatedCase = await forwardCaseToNextLevel(
      caseId,
      req.user.id,
      parsed.data.comments,
      forwardingText,
    );

    res.status(200).json({
      success: true,
      message: "POR forwarded to the next review level successfully.",
      data: updatedCase,
    });
  } catch (error) {
    handleControllerError(
      res,
      error,
      "Unable to forward POR to the next review level.",
    );
  }
};

/**
 * Return a POR for correction.
 * PATCH /api/cases/:id/review/return
 */
export const returnCaseForCorrectionController = async (
  req: Request,
  res: Response,
): Promise<void> => {
  try {
    if (!req.user) {
      res
        .status(401)
        .json({ success: false, message: "Authentication required." });
      return;
    }

    const caseId = getCaseId(req);

    if (!caseId) {
      res.status(400).json({ success: false, message: "Case ID is required." });
      return;
    }

    const parsed = workflowReturnCaseSchema.safeParse(req.body);

    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: parsed.error.issues.map((issue) => issue.message).join(", "),
      });
      return;
    }

    const updatedCase = await returnCaseForCorrection(
      caseId,
      req.user.id,
      parsed.data.comments,
    );

    res.status(200).json({
      success: true,
      message: "POR returned for correction successfully.",
      data: updatedCase,
    });
  } catch (error) {
    handleControllerError(res, error, "Unable to return POR for correction.");
  }
};

/**
 * Complete administrative review.
 * PATCH /api/cases/:id/review/complete
 */
export const completeAdministrativeReviewController = async (
  req: Request,
  res: Response,
): Promise<void> => {
  try {
    if (!req.user) {
      res
        .status(401)
        .json({ success: false, message: "Authentication required." });
      return;
    }

    const caseId = getCaseId(req);

    if (!caseId) {
      res.status(400).json({ success: false, message: "Case ID is required." });
      return;
    }

    const parsed = completeAdministrativeReviewSchema.safeParse(req.body);

    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: parsed.error.issues.map((issue) => issue.message).join(", "),
      });
      return;
    }

    const updatedCase = await completeAdministrativeReview(
      caseId,
      req.user.id,
      parsed.data.comments,
    );

    res.status(200).json({
      success: true,
      message: "Administrative review completed successfully.",
      data: updatedCase,
    });
  } catch (error) {
    handleControllerError(
      res,
      error,
      "Unable to complete administrative review.",
    );
  }
};

/**
 * Forward a case for official approval.
 * PATCH /api/cases/:id/official-forward
 */
export const forwardForOfficialApprovalController = async (
  req: Request,
  res: Response,
): Promise<void> => {
  try {
    if (!req.user) {
      res
        .status(401)
        .json({ success: false, message: "Authentication required." });
      return;
    }

    const caseId = getCaseId(req);

    if (!caseId) {
      res.status(400).json({ success: false, message: "Case ID is required." });
      return;
    }

    const parsed = forwardForOfficialApprovalSchema.safeParse(req.body);

    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: parsed.error.issues.map((issue) => issue.message).join(", "),
      });
      return;
    }

    const updatedCase = await forwardForOfficialApproval(
      caseId,
      req.user.id,
      parsed.data.destination,
      parsed.data.comments,
    );

    res.status(200).json({
      success: true,
      message: "POR forwarded for official approval successfully.",
      data: updatedCase,
    });
  } catch (error) {
    handleControllerError(
      res,
      error,
      "Unable to forward POR for official approval.",
    );
  }
};

/**
 * Reopen a case after administrative review.
 * PATCH /api/cases/:id/reopen
 */
export const reopenCaseController = async (
  req: Request,
  res: Response,
): Promise<void> => {
  try {
    if (!req.user) {
      res
        .status(401)
        .json({ success: false, message: "Authentication required." });
      return;
    }

    const caseId = getCaseId(req);

    if (!caseId) {
      res.status(400).json({ success: false, message: "Case ID is required." });
      return;
    }

    const parsed = reopenCaseSchema.safeParse(req.body);

    if (!parsed.success) {
      res.status(400).json({
        success: false,
        message: parsed.error.issues.map((issue) => issue.message).join(", "),
      });
      return;
    }

    const updatedCase = await reopenCase(
      caseId,
      req.user.id,
      parsed.data.reason,
    );

    res.status(200).json({
      success: true,
      message: "POR case reopened successfully.",
      data: updatedCase,
    });
  } catch (error) {
    handleControllerError(res, error, "Unable to reopen POR case.");
  }
};

/**
 * Get the activity history of a POR case.
 * GET /api/cases/:id/history
 */
export const getCaseHistoryController = async (
  req: Request,
  res: Response,
): Promise<void> => {
  try {
    if (!req.user) {
      res
        .status(401)
        .json({ success: false, message: "Authentication required." });
      return;
    }

    const caseId = getCaseId(req);

    if (!caseId) {
      res.status(400).json({ success: false, message: "Invalid case ID." });
      return;
    }

    const history = await getCaseHistory(caseId, req.user.id);

    res.status(200).json({
      success: true,
      message: "Case history retrieved successfully.",
      data: history,
    });
  } catch (error) {
    handleControllerError(res, error, "Failed to retrieve case history.");
  }
};
