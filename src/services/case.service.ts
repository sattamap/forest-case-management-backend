import mongoose from "mongoose";

import Case from "../models/Case.model.js";
import { CASE_STATUSES } from "../types/case.types.js";

import { porDraftSchema, porSubmissionSchema } from "../validators/por.validator.js";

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
 * Update an existing POR draft.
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

  if (caseRecord.status !== CASE_STATUSES.DRAFT) {
    throw new CaseServiceError("Only draft cases can be edited.", 400);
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

  caseRecord.formData = parsedData.data as typeof caseRecord.formData;

  await caseRecord.save();

  return caseRecord;
};

/**
 * Submit a completed POR case.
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

  if (caseRecord.status !== CASE_STATUSES.DRAFT) {
    throw new CaseServiceError("Only draft cases can be submitted.", 400);
  }

  const parsedData = porSubmissionSchema.safeParse(caseRecord.formData);

  if (!parsedData.success) {
    throw new CaseServiceError(
      parsedData.error.issues.map((issue) => issue.message).join(", "),
      400,
    );
  }

  // Atomically submit only if the case is still a draft.
  const submittedCase = await Case.findOneAndUpdate(
    {
      _id: caseId,
      createdBy: userId,
      status: CASE_STATUSES.DRAFT,
    },
    {
      $set: {
        formData: parsedData.data,
        status: CASE_STATUSES.SUBMITTED,
        submittedAt: new Date(),
      },
    },
    {
      new: true,
      runValidators: true,
    },
  );

  if (!submittedCase) {
    throw new CaseServiceError(
      "The case could not be submitted. It may have already been submitted.",
      409,
    );
  }

  return submittedCase;
};
