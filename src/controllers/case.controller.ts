import type { Request, Response } from "express";

import {
  createCase,
  getMyCases,
  getCaseById,
  updateCaseDraft,
  submitCase,
  CaseServiceError,
  startCaseReview,
  returnCaseForCorrection,
  getCaseHistory,
} from "../services/case.service.js";

import { returnCaseSchema } from "../validators/case-review.validator.js";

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
      res.status(401).json({
        success: false,
        message: "Authentication required.",
      });
      return;
    }

    const newCase = await createCase(req.user.id, req.body);

    res.status(201).json({
      success: true,
      message: "POR draft created successfully.",
      data: newCase,
    });
  } catch (error) {
    if (error instanceof CaseServiceError) {
      res.status(error.statusCode).json({
        success: false,
        message: error.message,
      });
      return;
    }

    res.status(500).json({
      success: false,
      message: "Unable to create POR draft.",
    });
  }
};

/**
 * Get cases created by or assigned to the logged-in user.
 * GET /api/cases/my-cases
 */
export const getMyCasesController = async (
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

    const cases = await getMyCases(req.user.id);

    res.status(200).json({
      success: true,
      count: cases.length,
      data: cases,
    });
  } catch (error) {
    if (error instanceof CaseServiceError) {
      res.status(error.statusCode).json({
        success: false,
        message: error.message,
      });
      return;
    }

    res.status(500).json({
      success: false,
      message: "Unable to retrieve cases.",
    });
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
      res.status(401).json({
        success: false,
        message: "Authentication required.",
      });
      return;
    }

    const caseId = req.params.id;

    if (!caseId || typeof caseId !== "string") {
      res.status(400).json({
        success: false,
        message: "Case ID is required.",
      });
      return;
    }

    const caseRecord = await getCaseById(caseId, req.user.id);

    res.status(200).json({
      success: true,
      data: caseRecord,
    });
  } catch (error) {
    if (error instanceof CaseServiceError) {
      res.status(error.statusCode).json({
        success: false,
        message: error.message,
      });
      return;
    }

    res.status(500).json({
      success: false,
      message: "Unable to retrieve case.",
    });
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
      res.status(401).json({
        success: false,
        message: "Authentication required.",
      });
      return;
    }

    const caseId = req.params.id;

    if (!caseId || typeof caseId !== "string") {
      res.status(400).json({
        success: false,
        message: "Case ID is required.",
      });
      return;
    }

    const updatedCase = await updateCaseDraft(caseId, req.user.id, req.body);

    res.status(200).json({
      success: true,
      message: "POR draft updated successfully.",
      data: updatedCase,
    });
  } catch (error) {
    if (error instanceof CaseServiceError) {
      res.status(error.statusCode).json({
        success: false,
        message: error.message,
      });
      return;
    }

    res.status(500).json({
      success: false,
      message: "Unable to update POR draft.",
    });
  }
};

/**
 * Submit a POR case.
 * PATCH /api/cases/:id/submit
 */
export const submitCaseController = async (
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

    const caseId = req.params.id;

    if (!caseId || typeof caseId !== "string") {
      res.status(400).json({
        success: false,
        message: "Case ID is required.",
      });
      return;
    }

    const submittedCase = await submitCase(caseId, req.user.id);

    res.status(200).json({
      success: true,
      message: "POR case submitted successfully.",
      data: submittedCase,
    });
  } catch (error) {
    if (error instanceof CaseServiceError) {
      res.status(error.statusCode).json({
        success: false,
        message: error.message,
      });
      return;
    }

    res.status(500).json({
      success: false,
      message: "Unable to submit POR case.",
    });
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
      res.status(401).json({
        success: false,
        message: "Authentication required.",
      });
      return;
    }

    const caseId = req.params.id;

    if (!caseId || typeof caseId !== "string") {
      res.status(400).json({
        success: false,
        message: "Case ID is required.",
      });
      return;
    }

    const updatedCase = await startCaseReview(caseId, req.user.id);

    res.status(200).json({
      success: true,
      message: "POR review started successfully.",
      data: updatedCase,
    });
  } catch (error) {
    if (error instanceof CaseServiceError) {
      res.status(error.statusCode).json({
        success: false,
        message: error.message,
      });
      return;
    }

    res.status(500).json({
      success: false,
      message: "Unable to start POR review.",
    });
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
      res.status(401).json({
        success: false,
        message: "Authentication required.",
      });
      return;
    }

    const caseId = req.params.id;

    if (!caseId || typeof caseId !== "string") {
      res.status(400).json({
        success: false,
        message: "Case ID is required.",
      });
      return;
    }

    const parsed = returnCaseSchema.safeParse(req.body);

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
    if (error instanceof CaseServiceError) {
      res.status(error.statusCode).json({
        success: false,
        message: error.message,
      });
      return;
    }

    res.status(500).json({
      success: false,
      message: "Unable to return POR for correction.",
    });
  }
};

/**
 * Get the activity history of a POR case.
 */
export const getCaseHistoryController = async (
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

    const caseId = req.params.id;

    if (!caseId || typeof caseId !== "string") {
      res.status(400).json({
        success: false,
        message: "Invalid case ID.",
      });
      return;
    }

    const history = await getCaseHistory(caseId, req.user.id);

    res.status(200).json({
      success: true,
      message: "Case history retrieved successfully.",
      data: history,
    });
  } catch (error) {
    if (error instanceof CaseServiceError) {
      res.status(error.statusCode).json({
        success: false,
        message: error.message,
      });
      return;
    }

    res.status(500).json({
      success: false,
      message: "Failed to retrieve case history.",
    });
  }
};
