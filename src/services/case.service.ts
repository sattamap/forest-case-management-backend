import mongoose from "mongoose";

import Case from "../models/Case.model.js";
import User from "../models/User.model.js";

import { CASE_STATUSES } from "../types/case.types.js";
import { USER_ROLES } from "../types/user.types.js";

import {
  porDraftSchema,
  porSubmissionSchema,
} from "../validators/por.validator.js";

export class CaseServiceError extends Error {
  constructor(
    message: string,
    public statusCode: number,
  ) {
    super(message);
    this.name = "CaseServiceError";
  }
}

const validateObjectId = (id: string): void => {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new CaseServiceError("Invalid case ID.", 400);
  }
};

/**
 * Create a POR case as a draft.
 */
export const createCase = async (userId: string, input: unknown) => {
  if (!mongoose.Types.ObjectId.isValid(userId)) {
    throw new CaseServiceError("Invalid user ID.", 400);
  }

  const parsedData = porDraftSchema.safeParse(input);

  if (!parsedData.success) {
    throw new CaseServiceError(
      parsedData.error.issues.map((issue) => issue.message).join(", "),
      400,
    );
  }

  const newCase = await Case.create({
    createdBy: new mongoose.Types.ObjectId(userId),
    assignedTo: null,
    formData: parsedData.data,
    formVersion: 1,
    status: CASE_STATUSES.DRAFT,
    submittedAt: null,

    history: [
      {
        performedBy: new mongoose.Types.ObjectId(userId),
        action: "created",
        comments: "POR case created.",
        performedAt: new Date(),
      },
    ],
  });

  return newCase;
};

/**
 * Get cases created by or assigned to the logged-in user.
 */
export const getMyCases = async (userId: string) => {
  if (!mongoose.Types.ObjectId.isValid(userId)) {
    throw new CaseServiceError("Invalid user ID.", 400);
  }

  return Case.find({
    $or: [{ createdBy: userId }, { assignedTo: userId }],
  })
    .sort({ createdAt: -1 })
    .lean();
};

/**
 * Get one case if the logged-in user created it
 * or is currently assigned to it.
 */
export const getCaseById = async (caseId: string, userId: string) => {
  validateObjectId(caseId);

  if (!mongoose.Types.ObjectId.isValid(userId)) {
    throw new CaseServiceError("Invalid user ID.", 400);
  }

  const caseRecord = await Case.findOne({
    _id: caseId,
    $or: [{ createdBy: userId }, { assignedTo: userId }],
  });

  if (!caseRecord) {
    throw new CaseServiceError("Case not found or access denied.", 404);
  }

  return caseRecord;
};

/**
 * Merge nested draft data.
 * Objects are merged recursively; arrays are replaced.
 */
const mergeDraftData = (
  existing: Record<string, unknown>,
  updates: Record<string, unknown>,
): Record<string, unknown> => {
  const result = { ...existing };

  for (const [key, value] of Object.entries(updates)) {
    const currentValue = result[key];

    if (
      value !== null &&
      typeof value === "object" &&
      !Array.isArray(value) &&
      currentValue !== null &&
      typeof currentValue === "object" &&
      !Array.isArray(currentValue)
    ) {
      result[key] = mergeDraftData(
        currentValue as Record<string, unknown>,
        value as Record<string, unknown>,
      );
    } else {
      result[key] = value;
    }
  }

  return result;
};

/**
 * Update an existing POR draft or returned case.
 */
export const updateCaseDraft = async (
  caseId: string,
  userId: string,
  input: unknown,
) => {
  validateObjectId(caseId);

  if (!mongoose.Types.ObjectId.isValid(userId)) {
    throw new CaseServiceError("Invalid user ID.", 400);
  }

  const caseRecord = await Case.findOne({
    _id: caseId,
    createdBy: userId,
  });

  if (!caseRecord) {
    throw new CaseServiceError("Case not found or access denied.", 404);
  }

  if (
    caseRecord.status !== CASE_STATUSES.DRAFT &&
    caseRecord.status !== CASE_STATUSES.RETURNED
  ) {
    throw new CaseServiceError(
      "Only draft or returned cases can be edited.",
      400,
    );
  }

  if (input === null || typeof input !== "object" || Array.isArray(input)) {
    throw new CaseServiceError("Invalid POR draft data.", 400);
  }

  const existingData = caseRecord.formData as unknown as Record<
    string,
    unknown
  >;

  const mergedData = mergeDraftData(
    existingData,
    input as Record<string, unknown>,
  );

  const parsedData = porDraftSchema.safeParse(mergedData);

  if (!parsedData.success) {
    throw new CaseServiceError(
      parsedData.error.issues.map((issue) => issue.message).join(", "),
      400,
    );
  }

  // Update only if the case is still editable.
  // This prevents an edit from overwriting a simultaneous submission.
  const updatedCase = await Case.findOneAndUpdate(
    {
      _id: caseId,
      createdBy: userId,
      status: {
        $in: [CASE_STATUSES.DRAFT, CASE_STATUSES.RETURNED],
      },
    },
    {
      $set: {
        formData: parsedData.data,
      },
      $push: {
        history: {
          performedBy: new mongoose.Types.ObjectId(userId),
          action: "updated",
          comments: "POR case information updated.",
          performedAt: new Date(),
        },
      },
    },
    {
      new: true,
      runValidators: true,
    },
  );

  if (!updatedCase) {
    throw new CaseServiceError(
      "The case status changed. Please refresh and try again.",
      409,
    );
  }

  return updatedCase;
};

/**
 * Submit a completed POR case.
 * Supports both first submission and resubmission after correction.
 */
export const submitCase = async (caseId: string, userId: string) => {
  validateObjectId(caseId);

  if (!mongoose.Types.ObjectId.isValid(userId)) {
    throw new CaseServiceError("Invalid user ID.", 400);
  }

  const caseRecord = await Case.findOne({
    _id: caseId,
    createdBy: userId,
  });

  if (!caseRecord) {
    throw new CaseServiceError("Case not found or access denied.", 404);
  }

  if (
    caseRecord.status !== CASE_STATUSES.DRAFT &&
    caseRecord.status !== CASE_STATUSES.RETURNED
  ) {
    throw new CaseServiceError(
      "Only draft or returned cases can be submitted.",
      400,
    );
  }

  const parsedData = porSubmissionSchema.safeParse(caseRecord.formData);

  if (!parsedData.success) {
    throw new CaseServiceError(
      parsedData.error.issues.map((issue) => issue.message).join(", "),
      400,
    );
  }

  const isResubmission = caseRecord.status === CASE_STATUSES.RETURNED;

  const updatedCase = await Case.findOneAndUpdate(
    {
      _id: caseId,
      createdBy: userId,
      status: {
        $in: [CASE_STATUSES.DRAFT, CASE_STATUSES.RETURNED],
      },
    },
    {
      $set: {
        formData: parsedData.data,
        status: CASE_STATUSES.SUBMITTED,
        submittedAt: new Date(),
      },
      $push: {
        history: {
          performedBy: new mongoose.Types.ObjectId(userId),
          action: isResubmission ? "resubmitted" : "submitted",
          comments: isResubmission
            ? "POR case corrected and resubmitted."
            : "POR case submitted for review.",
          performedAt: new Date(),
        },
      },
    },
    {
      new: true,
      runValidators: true,
    },
  );

  if (!updatedCase) {
    throw new CaseServiceError(
      "The case could not be submitted. It may have already been submitted.",
      409,
    );
  }

  return updatedCase;
};

/**
 * Verify that the Moderator supervises the Data Entry Officer
 * who created the POR.
 */
const verifyAssignedModerator = async (
  caseRecord: {
    createdBy: mongoose.Types.ObjectId;
  },
  moderatorId: string,
) => {
  const moderator = await User.findOne({
    _id: moderatorId,
    role: USER_ROLES.MODERATOR,
    isActive: true,
  });

  if (!moderator) {
    throw new CaseServiceError("Active Moderator account not found.", 403);
  }

  const dataEntryUser = await User.findOne({
    _id: caseRecord.createdBy,
    role: USER_ROLES.DATA_ENTRY,
    isActive: true,
    moderatorId: moderator._id,
  });

  if (!dataEntryUser) {
    throw new CaseServiceError(
      "You are not authorized to review this POR.",
      403,
    );
  }
};

/**
 * Start reviewing a submitted POR.
 */
export const startCaseReview = async (caseId: string, moderatorId: string) => {
  validateObjectId(caseId);

  if (!mongoose.Types.ObjectId.isValid(moderatorId)) {
    throw new CaseServiceError("Invalid Moderator ID.", 400);
  }

  const caseRecord = await Case.findById(caseId);

  if (!caseRecord) {
    throw new CaseServiceError("Case not found.", 404);
  }

  await verifyAssignedModerator(caseRecord, moderatorId);

  if (caseRecord.status !== CASE_STATUSES.SUBMITTED) {
    throw new CaseServiceError("Only submitted cases can enter review.", 400);
  }

  const now = new Date();
  const moderatorObjectId = new mongoose.Types.ObjectId(moderatorId);

  const updatedCase = await Case.findOneAndUpdate(
    {
      _id: caseId,
      status: CASE_STATUSES.SUBMITTED,
    },
    {
      $set: {
        status: CASE_STATUSES.UNDER_REVIEW,
      },
      $push: {
        reviewHistory: {
          reviewedBy: moderatorObjectId,
          action: "review_started",
          comments: "",
          reviewedAt: now,
        },
        history: {
          performedBy: moderatorObjectId,
          action: "review_started",
          comments: "Moderator started reviewing the POR case.",
          performedAt: now,
        },
      },
    },
    {
      new: true,
      runValidators: true,
    },
  );

  if (!updatedCase) {
    throw new CaseServiceError(
      "The case status changed. Please refresh and try again.",
      409,
    );
  }

  return updatedCase;
};

/**
 * Return a POR to its creator for correction.
 */
export const returnCaseForCorrection = async (
  caseId: string,
  moderatorId: string,
  comments: string,
) => {
  validateObjectId(caseId);

  if (!mongoose.Types.ObjectId.isValid(moderatorId)) {
    throw new CaseServiceError("Invalid Moderator ID.", 400);
  }

  const caseRecord = await Case.findById(caseId);

  if (!caseRecord) {
    throw new CaseServiceError("Case not found.", 404);
  }

  await verifyAssignedModerator(caseRecord, moderatorId);

  if (caseRecord.status !== CASE_STATUSES.UNDER_REVIEW) {
    throw new CaseServiceError("Only cases under review can be returned.", 400);
  }

  const now = new Date();
  const moderatorObjectId = new mongoose.Types.ObjectId(moderatorId);

  const updatedCase = await Case.findOneAndUpdate(
    {
      _id: caseId,
      status: CASE_STATUSES.UNDER_REVIEW,
    },
    {
      $set: {
        status: CASE_STATUSES.RETURNED,
      },
      $push: {
        reviewHistory: {
          reviewedBy: moderatorObjectId,
          action: "returned",
          comments,
          reviewedAt: now,
        },
        history: {
          performedBy: moderatorObjectId,
          action: "returned",
          comments,
          performedAt: now,
        },
      },
    },
    {
      new: true,
      runValidators: true,
    },
  );

  if (!updatedCase) {
    throw new CaseServiceError(
      "The case status changed. Please refresh and try again.",
      409,
    );
  }

  return updatedCase;
};

/**
 * Get the complete activity history of a POR case.
 *
 * Only the original creator or currently assigned user
 * can view the case history.
 */
export const getCaseHistory = async (caseId: string, userId: string) => {
  validateObjectId(caseId);

  if (!mongoose.Types.ObjectId.isValid(userId)) {
    throw new CaseServiceError("Invalid user ID.", 400);
  }

  const caseRecord = await Case.findOne({
    _id: caseId,
    $or: [{ createdBy: userId }, { assignedTo: userId }],
  })
    .select("history createdBy assignedTo")
    .populate({
      path: "history.performedBy",
      select: "name email role",
    })
    .lean();

  if (!caseRecord) {
    throw new CaseServiceError("Case not found or access denied.", 404);
  }

  return caseRecord.history;
};
