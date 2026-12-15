import mongoose from "mongoose";

import Case from "../models/Case.model.js";
import User from "../models/User.model.js";

import {
  CASE_STATUSES,
  REVIEW_LEVELS,
  ADMINISTRATIVE_REVIEW_STATUSES,
  OFFICIAL_APPROVAL_STATUSES,
  FORWARDING_SIGNATURE_STATUSES,
} from "../types/case.types.js";

import type { ReviewLevel } from "../types/case.types.js";

import { USER_ROLES } from "../types/user.types.js";
import type { UserRole } from "../types/user.types.js";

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

const validateUserId = (id: string): void => {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new CaseServiceError("Invalid user ID.", 400);
  }
};

/**
 * Safely retrieve the MongoDB ObjectId from a Mongoose User document.
 */
const getUserObjectId = (user: {
  get: (path: string) => unknown;
}): mongoose.Types.ObjectId => {
  const id = user.get("_id");

  if (!(id instanceof mongoose.Types.ObjectId)) {
    throw new CaseServiceError("Unable to retrieve user ID.", 500);
  }

  return id;
};

/**
 * Get the case access filter based on user hierarchy.
 *
 * Super Admin: all cases.
 * Admin: cases created under their Admin hierarchy.
 * Moderator: cases created by their Data Entry Officers.
 * Data Entry: own cases.
 */
const getCaseAccessFilter = async (
  userId: string,
): Promise<Record<string, unknown>> => {
  validateUserId(userId);

  const user = await User.findById(userId).select("_id role isActive");

  if (!user || !user.isActive) {
    throw new CaseServiceError("Active user account not found.", 403);
  }

  if (user.role === USER_ROLES.SUPER_ADMIN) {
    return {};
  }

  if (user.role === USER_ROLES.ADMIN) {
    const dataEntryIds = await User.find({
      role: USER_ROLES.DATA_ENTRY,
      adminId: user._id,
    }).distinct("_id");

    return {
      $or: [{ createdBy: { $in: dataEntryIds } }, { assignedTo: user._id }],
    };
  }

  if (user.role === USER_ROLES.MODERATOR) {
    const dataEntryIds = await User.find({
      role: USER_ROLES.DATA_ENTRY,
      moderatorId: user._id,
    }).distinct("_id");

    return {
      $or: [{ createdBy: { $in: dataEntryIds } }, { assignedTo: user._id }],
    };
  }

  if (user.role === USER_ROLES.DATA_ENTRY) {
    return {
      $or: [{ createdBy: user._id }, { assignedTo: user._id }],
    };
  }

  throw new CaseServiceError("You are not authorized to access cases.", 403);
};

/**
 * Get the creator and reviewer information for a case.
 */
const getCaseOwner = async (createdBy: mongoose.Types.ObjectId) => {
  const owner = await User.findById(createdBy).select(
    "_id name role isActive adminId moderatorId",
  );

  if (!owner || owner.role !== USER_ROLES.DATA_ENTRY) {
    throw new CaseServiceError(
      "The original Data Entry Officer could not be found.",
      404,
    );
  }

  return owner;
};

/**
 * Verify that the logged-in reviewer is authorized
 * for the case's current review level.
 */
const verifyCaseReviewer = async (
  caseRecord: {
    createdBy: mongoose.Types.ObjectId;
    assignedTo: mongoose.Types.ObjectId | null;
    reviewLevel: ReviewLevel | null;
  },
  reviewerId: string,
) => {
  const reviewer = await User.findOne({
    _id: reviewerId,
    isActive: true,
  }).select("_id name email role adminId moderatorId signatureProfile");

  if (!reviewer) {
    throw new CaseServiceError("Active reviewer account not found.", 403);
  }

  const owner = await getCaseOwner(caseRecord.createdBy);

  if (caseRecord.assignedTo?.toString() !== reviewerId) {
    throw new CaseServiceError("This case is not assigned to you.", 403);
  }

  if (reviewer.role === USER_ROLES.MODERATOR) {
    if (
      caseRecord.reviewLevel !== REVIEW_LEVELS.MODERATOR ||
      owner.moderatorId?.toString() !== reviewerId
    ) {
      throw new CaseServiceError(
        "You are not authorized to review this case.",
        403,
      );
    }
  } else if (reviewer.role === USER_ROLES.ADMIN) {
    if (
      caseRecord.reviewLevel !== REVIEW_LEVELS.ADMIN ||
      owner.adminId?.toString() !== reviewerId
    ) {
      throw new CaseServiceError(
        "You are not authorized to review this case.",
        403,
      );
    }
  } else if (reviewer.role === USER_ROLES.SUPER_ADMIN) {
    if (caseRecord.reviewLevel !== REVIEW_LEVELS.SUPER_ADMIN) {
      throw new CaseServiceError(
        "You are not authorized to review this case.",
        403,
      );
    }
  } else {
    throw new CaseServiceError("This user role cannot review POR cases.", 403);
  }

  return { reviewer, owner };
};

type ForwardingMemoTarget = "toForestConservator" | "toMagistrate";

export type ForwardingSigningMethod = "digital" | "physical_pending";

/**
 * Save a forwarding memo and capture the reviewer's signature.
 *
 * Moderator: toForestConservator
 * Admin: toMagistrate
 *
 * Signature details are always captured from the authenticated
 * reviewer's saved profile, never from frontend input.
 */
export const saveCaseForwardingMemo = async (
  caseId: string,
  reviewerId: string,
  target: ForwardingMemoTarget,
  memoNumber: string,
  memoDate: string,
  forwardingText: string,
  signingMethod: ForwardingSigningMethod,
) => {
  validateObjectId(caseId);
  validateUserId(reviewerId);

  const normalizedMemoNumber = memoNumber.trim();
  const normalizedForwardingText = forwardingText.trim();

  if (!normalizedForwardingText || normalizedForwardingText.length > 3000) {
    throw new CaseServiceError(
      "A forwarding description is required (maximum 3000 characters).",
      400,
    );
  }

  if (!normalizedMemoNumber) {
    throw new CaseServiceError("Memo number is required.", 400);
  }

  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(memoDate) ||
    Number.isNaN(Date.parse(`${memoDate}T00:00:00.000Z`)) ||
    new Date(`${memoDate}T00:00:00.000Z`).toISOString().slice(0, 10) !==
      memoDate
  ) {
    throw new CaseServiceError("A valid memo date is required.", 400);
  }

  if (!["digital", "physical_pending"].includes(signingMethod)) {
    throw new CaseServiceError("Invalid signing method.", 400);
  }

  const caseRecord = await Case.findById(caseId);

  if (!caseRecord) {
    throw new CaseServiceError("Case not found.", 404);
  }

  const { reviewer } = await verifyCaseReviewer(caseRecord, reviewerId);

  if (caseRecord.status !== CASE_STATUSES.UNDER_REVIEW) {
    throw new CaseServiceError(
      "The case must be under review to save forwarding information.",
      400,
    );
  }

  const expectedRole =
    target === "toForestConservator" ? USER_ROLES.MODERATOR : USER_ROLES.ADMIN;

  if (reviewer.role !== expectedRole) {
    throw new CaseServiceError(
      "You are not authorized to complete this forwarding memo.",
      403,
    );
  }

  const signaturePath = `forwardingSignatures.${target}`;
  const signatureStatusPath = `forwardingSignatureStatuses.${target}`;
  const memoPath = `formData.forwardingInformation.${target}`;

  const updateFields: Record<string, unknown> = {
    [`${memoPath}.memoNumber`]: normalizedMemoNumber,
    [`${memoPath}.memoDate`]: memoDate,
    [`${memoPath}.forwardingText`]: normalizedForwardingText,
  };

  if (signingMethod === "digital") {
    const signatureProfile = reviewer.signatureProfile;

    if (
      !signatureProfile?.imageUrl?.trim() ||
      !signatureProfile.designation?.trim()
    ) {
      throw new CaseServiceError(
        "Please upload your signature and set your designation before signing.",
        400,
      );
    }

    updateFields[signaturePath] = {
      userId: getUserObjectId(reviewer),
      name: reviewer.name,
      imageUrl: signatureProfile.imageUrl,
      designation: signatureProfile.designation,
      signedAt: new Date(),
    };

    updateFields[signatureStatusPath] = {
      status: FORWARDING_SIGNATURE_STATUSES.DIGITALLY_SIGNED,
      physicalSignatureConfirmedAt: null,
      physicalSignatureConfirmedBy: null,
    };
  } else {
    updateFields[signaturePath] = null;

    updateFields[signatureStatusPath] = {
      status: FORWARDING_SIGNATURE_STATUSES.PENDING_PHYSICAL_SIGNATURE,
      physicalSignatureConfirmedAt: null,
      physicalSignatureConfirmedBy: null,
    };
  }

  const updatedCase = await Case.findOneAndUpdate(
    {
      _id: caseId,
      status: CASE_STATUSES.UNDER_REVIEW,
      reviewLevel: reviewer.role,
      assignedTo: getUserObjectId(reviewer),
      [`${signatureStatusPath}.status`]: {
        $ne: FORWARDING_SIGNATURE_STATUSES.PHYSICALLY_SIGNED,
      },
    },
    {
      $set: updateFields,
      $push: {
        history: {
          performedBy: getUserObjectId(reviewer),
          action: "forwarded",
          comments:
            signingMethod === "digital"
              ? "Forwarding memo saved with digital signature."
              : "Forwarding memo saved without digital signature. Physical signature pending.",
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
      "This memo has already been saved, or the case status changed. Refresh the case and try again.",
      409,
    );
  }

  return updatedCase;
};

/**
 * Find an active reviewer at the requested level.
 */
const findActiveReviewer = async (
  id: mongoose.Types.ObjectId | null,
  role: UserRole,
) => {
  if (!id) {
    throw new CaseServiceError(
      `No assigned ${role} was found for this case.`,
      400,
    );
  }

  const reviewer = await User.findOne({
    _id: id,
    role,
    isActive: true,
  });

  if (!reviewer) {
    throw new CaseServiceError(
      `The assigned ${role} account is unavailable.`,
      400,
    );
  }

  return reviewer;
};
/**
 * Create a POR case as a draft.
 */
export const createCase = async (userId: string, input: unknown) => {
  validateUserId(userId);

  const creator = await User.findOne({
    _id: userId,
    role: USER_ROLES.DATA_ENTRY,
    isActive: true,
  });

  if (!creator) {
    throw new CaseServiceError(
      "Only an active Data Entry Officer can create a POR case.",
      403,
    );
  }

  const parsedData = porDraftSchema.safeParse(input);

  if (!parsedData.success) {
    throw new CaseServiceError(
      parsedData.error.issues.map((issue) => issue.message).join(", "),
      400,
    );
  }

  const now = new Date();

  const newCase = await Case.create({
    createdBy: creator._id,
    assignedTo: null,
    formData: parsedData.data,
    formVersion: 1,
    status: CASE_STATUSES.DRAFT,
    submittedAt: null,

    reviewLevel: null,

    administrativeReviewStatus: ADMINISTRATIVE_REVIEW_STATUSES.PENDING,

    officialApprovalStatus: OFFICIAL_APPROVAL_STATUSES.NOT_FORWARDED,

    reviewHistory: [],
    reopenHistory: [],

    history: [
      {
        performedBy: creator._id,
        action: "created",
        comments: "POR case created.",
        performedAt: now,
      },
    ],
  });

  return newCase;
};

/**
 * Get cases accessible to the logged-in user.
 */

export const getMyCases = async (userId: string) => {
  const accessFilter = await getCaseAccessFilter(userId);

  return Case.find(accessFilter)
    .populate({
      path: "createdBy",
      select: "_id name role",
    })
    .populate({
      path: "assignedTo",
      select: "_id name role",
    })
    .sort({ createdAt: -1 })
    .lean();
};

/**
 * Get one case if the logged-in user has access
 * through their hierarchy or current assignment.
 */
export const getCaseById = async (caseId: string, userId: string) => {
  validateObjectId(caseId);

  const accessFilter = await getCaseAccessFilter(userId);

  const caseRecord = await Case.findOne({
    _id: caseId,
    ...accessFilter,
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
 * Update a draft or a case routed back to Data Entry.
 */
export const updateCaseDraft = async (
  caseId: string,
  userId: string,
  input: unknown,
) => {
  validateObjectId(caseId);
  validateUserId(userId);

  const caseRecord = await Case.findOne({
    _id: caseId,
    createdBy: userId,
  });

  if (!caseRecord) {
    throw new CaseServiceError("Case not found or access denied.", 404);
  }

  const isDraft = caseRecord.status === CASE_STATUSES.DRAFT;

  const isReturnedToDataEntry =
    caseRecord.status === CASE_STATUSES.RETURNED &&
    caseRecord.reviewLevel === null &&
    caseRecord.assignedTo?.toString() === userId;

  if (!isDraft && !isReturnedToDataEntry) {
    throw new CaseServiceError(
      "This case is not currently available for Data Entry correction.",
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

  const updateFilter = {
    _id: caseId,
    createdBy: userId,
    status: isDraft ? CASE_STATUSES.DRAFT : CASE_STATUSES.RETURNED,
    reviewLevel: null,
    ...(isReturnedToDataEntry ? { assignedTo: userId } : {}),
  };

  const updatedCase = await Case.findOneAndUpdate(
    updateFilter,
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
 * Submit a new draft or resubmit a case returned
 * to the Data Entry Officer.
 */
export const submitCase = async (caseId: string, userId: string) => {
  validateObjectId(caseId);
  validateUserId(userId);

  const caseRecord = await Case.findOne({
    _id: caseId,
    createdBy: userId,
  });

  if (!caseRecord) {
    throw new CaseServiceError("Case not found or access denied.", 404);
  }

  const isDraft = caseRecord.status === CASE_STATUSES.DRAFT;

  const isResubmission =
    caseRecord.status === CASE_STATUSES.RETURNED &&
    caseRecord.reviewLevel === null &&
    caseRecord.assignedTo?.toString() === userId;

  if (!isDraft && !isResubmission) {
    throw new CaseServiceError(
      "Only a draft or a case returned to Data Entry can be submitted.",
      400,
    );
  }

  const creator = await User.findOne({
    _id: userId,
    role: USER_ROLES.DATA_ENTRY,
    isActive: true,
  });

  if (!creator) {
    throw new CaseServiceError(
      "Active Data Entry Officer account not found.",
      403,
    );
  }

  const moderator = await findActiveReviewer(
    creator.moderatorId,
    USER_ROLES.MODERATOR,
  );

  const parsedData = porSubmissionSchema.safeParse(caseRecord.formData);

  if (!parsedData.success) {
    throw new CaseServiceError(
      parsedData.error.issues
        .map((issue) => {
          const field = issue.path.join(".");
          return `${field || "formData"}: ${issue.message}`;
        })
        .join("; "),
      400,
    );
  }

  const now = new Date();

  const submitFilter = {
    _id: caseId,
    createdBy: userId,
    status: isDraft ? CASE_STATUSES.DRAFT : CASE_STATUSES.RETURNED,
    reviewLevel: null,
    ...(isResubmission ? { assignedTo: userId } : {}),
  };

  const updatedCase = await Case.findOneAndUpdate(
    submitFilter,
    {
      $set: {
        formData: parsedData.data,
        status: CASE_STATUSES.SUBMITTED,
        reviewLevel: REVIEW_LEVELS.MODERATOR,
        assignedTo: moderator._id,
        submittedAt: now,
        administrativeReviewStatus: ADMINISTRATIVE_REVIEW_STATUSES.IN_PROGRESS,
      },
      $push: {
        history: {
          performedBy: creator._id,
          action: isResubmission ? "resubmitted" : "submitted",
          comments: isResubmission
            ? "POR case corrected and resubmitted to Moderator."
            : "POR case submitted for initial review.",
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
 * Start reviewing a submitted case.
 * Supports Moderator, Admin and Super Admin.
 */
export const startCaseReview = async (caseId: string, reviewerId: string) => {
  validateObjectId(caseId);
  validateUserId(reviewerId);

  const caseRecord = await Case.findById(caseId);

  if (!caseRecord) {
    throw new CaseServiceError("Case not found.", 404);
  }

  const { reviewer } = await verifyCaseReviewer(caseRecord, reviewerId);

  if (caseRecord.status !== CASE_STATUSES.SUBMITTED) {
    throw new CaseServiceError("Only submitted cases can enter review.", 400);
  }

  const now = new Date();

  // verifyCaseReviewer() has already confirmed that this is a
  // Moderator, Admin, or Super Admin reviewer.
  const reviewLevel = reviewer.role as ReviewLevel;

  const filter = {
    _id: new mongoose.Types.ObjectId(caseId),
    status: CASE_STATUSES.SUBMITTED,
    reviewLevel,
    assignedTo: getUserObjectId(reviewer),
  };

  const updatedCase = await Case.findOneAndUpdate(
    filter,
    {
      $set: {
        status: CASE_STATUSES.UNDER_REVIEW,
      },
      $push: {
        reviewHistory: {
          reviewedBy: getUserObjectId(reviewer),
          action: "review_started",
          comments: "",
          reviewedAt: now,
        },
        history: {
          performedBy: getUserObjectId(reviewer),
          action: "review_started",
          comments: `${reviewer.role} started reviewing the POR case.`,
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
 * Forward a reviewed case to the next review level.
 *
 * Moderator -> Admin
 * Admin -> Super Admin
 */
export const forwardCaseToNextLevel = async (
  caseId: string,
  reviewerId: string,
  comments: string,
  forwardingText: string,
) => {
  validateObjectId(caseId);
  validateUserId(reviewerId);

  const normalizedForwardingText = forwardingText.trim();

  if (!normalizedForwardingText) {
    throw new CaseServiceError("Forwarding description is required.", 400);
  }

  const caseRecord = await Case.findById(caseId);

  if (!caseRecord) {
    throw new CaseServiceError("Case not found.", 404);
  }

  const { reviewer, owner } = await verifyCaseReviewer(caseRecord, reviewerId);

  if (caseRecord.status !== CASE_STATUSES.UNDER_REVIEW) {
    throw new CaseServiceError(
      "Only cases under review can be forwarded.",
      400,
    );
  }

  let nextReviewer;
  let nextLevel: ReviewLevel;

  if (reviewer.role === USER_ROLES.MODERATOR) {
    nextReviewer = await findActiveReviewer(owner.adminId, USER_ROLES.ADMIN);
    nextLevel = REVIEW_LEVELS.ADMIN;
  } else if (reviewer.role === USER_ROLES.ADMIN) {
    nextReviewer = await User.findOne({
      role: USER_ROLES.SUPER_ADMIN,
      isActive: true,
    });

    if (!nextReviewer) {
      throw new CaseServiceError(
        "No active Super Admin account is available.",
        400,
      );
    }

    nextLevel = REVIEW_LEVELS.SUPER_ADMIN;
  } else {
    throw new CaseServiceError(
      "Super Admin must complete administrative review or forward for official approval.",
      400,
    );
  }

  const now = new Date();

  const forwardingTextPath =
    reviewer.role === USER_ROLES.MODERATOR
      ? "formData.forwardingInformation.toForestConservator.forwardingText"
      : "formData.forwardingInformation.toMagistrate.forwardingText";

  const updatedCase = await Case.findOneAndUpdate(
    {
      _id: caseId,
      status: CASE_STATUSES.UNDER_REVIEW,
      reviewLevel: reviewer.role,
      assignedTo: getUserObjectId(reviewer),
    },
    {
      $set: {
        status: CASE_STATUSES.SUBMITTED,
        reviewLevel: nextLevel,
        assignedTo: nextReviewer._id,
        [forwardingTextPath]: normalizedForwardingText,
      },
      $push: {
        history: {
          performedBy: getUserObjectId(reviewer),
          action: "forwarded",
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
 * Return a case to the next lower level.
 *
 * Moderator -> Data Entry
 * Admin -> Moderator
 * Super Admin -> Admin
 *
 * Also supports routing a returned case down one level:
 * Admin -> Moderator
 * Moderator -> Data Entry
 */
export const returnCaseForCorrection = async (
  caseId: string,
  reviewerId: string,
  comments: string,
) => {
  validateObjectId(caseId);
  validateUserId(reviewerId);

  const caseRecord = await Case.findById(caseId);

  if (!caseRecord) {
    throw new CaseServiceError("Case not found.", 404);
  }

  const { reviewer, owner } = await verifyCaseReviewer(caseRecord, reviewerId);

  const isUnderReview = caseRecord.status === CASE_STATUSES.UNDER_REVIEW;

  const isCoordinatingCorrection = caseRecord.status === CASE_STATUSES.RETURNED;

  if (!isUnderReview && !isCoordinatingCorrection) {
    throw new CaseServiceError(
      "This case cannot currently be returned or routed for correction.",
      400,
    );
  }

  let targetUser;
  let targetLevel: ReviewLevel | null;

  if (reviewer.role === USER_ROLES.MODERATOR) {
    targetUser = await User.findOne({
      _id: owner._id,
      role: USER_ROLES.DATA_ENTRY,
      isActive: true,
    });

    if (!targetUser) {
      throw new CaseServiceError(
        "The original Data Entry Officer is unavailable.",
        400,
      );
    }

    targetLevel = null;
  } else if (reviewer.role === USER_ROLES.ADMIN) {
    targetUser = await findActiveReviewer(
      owner.moderatorId,
      USER_ROLES.MODERATOR,
    );

    targetLevel = REVIEW_LEVELS.MODERATOR;
  } else if (reviewer.role === USER_ROLES.SUPER_ADMIN) {
    targetUser = await findActiveReviewer(owner.adminId, USER_ROLES.ADMIN);

    targetLevel = REVIEW_LEVELS.ADMIN;
  } else {
    throw new CaseServiceError("This user cannot return POR cases.", 403);
  }

  const now = new Date();

  const updatedCase = await Case.findOneAndUpdate(
    {
      _id: caseId,
      status: caseRecord.status,
      reviewLevel: reviewer.role,
      assignedTo: getUserObjectId(reviewer),
    },
    {
      $set: {
        status: CASE_STATUSES.RETURNED,
        reviewLevel: targetLevel,
        assignedTo: targetUser._id,
      },
      $push: {
        reviewHistory: {
          reviewedBy: reviewer._id,
          action: "returned",
          comments,
          reviewedAt: now,
        },
        history: {
          performedBy: getUserObjectId(reviewer),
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
 * Complete internal administrative review.
 * Only Super Admin can perform this action.
 */
export const completeAdministrativeReview = async (
  caseId: string,
  superAdminId: string,
  comments: string,
) => {
  validateObjectId(caseId);
  validateUserId(superAdminId);

  const caseRecord = await Case.findById(caseId);

  if (!caseRecord) {
    throw new CaseServiceError("Case not found.", 404);
  }

  const { reviewer } = await verifyCaseReviewer(caseRecord, superAdminId);

  if (
    reviewer.role !== USER_ROLES.SUPER_ADMIN ||
    caseRecord.status !== CASE_STATUSES.UNDER_REVIEW ||
    caseRecord.reviewLevel !== REVIEW_LEVELS.SUPER_ADMIN
  ) {
    throw new CaseServiceError(
      "Only Super Admin can complete the final administrative review.",
      403,
    );
  }

  const now = new Date();

  const updatedCase = await Case.findOneAndUpdate(
    {
      _id: caseId,
      status: CASE_STATUSES.UNDER_REVIEW,
      reviewLevel: REVIEW_LEVELS.SUPER_ADMIN,
      assignedTo: getUserObjectId(reviewer),
      officialApprovalStatus: OFFICIAL_APPROVAL_STATUSES.NOT_FORWARDED,
    },
    {
      $set: {
        status: CASE_STATUSES.CLOSED,
        reviewLevel: null,
        assignedTo: null,
        administrativeReviewStatus: ADMINISTRATIVE_REVIEW_STATUSES.COMPLETED,
      },
      $push: {
        history: {
          performedBy: getUserObjectId(reviewer),
          action: "administrative_review_completed",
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
      "The case could not be completed. Refresh and try again.",
      409,
    );
  }

  return updatedCase;
};

/**
 * Forward a case for official approval or further action.
 * Only Super Admin can perform this action.
 */
export const forwardForOfficialApproval = async (
  caseId: string,
  superAdminId: string,
  destination: string,
  comments: string,
) => {
  validateObjectId(caseId);
  validateUserId(superAdminId);

  const caseRecord = await Case.findById(caseId);

  if (!caseRecord) {
    throw new CaseServiceError("Case not found.", 404);
  }

  const { reviewer } = await verifyCaseReviewer(caseRecord, superAdminId);

  if (
    reviewer.role !== USER_ROLES.SUPER_ADMIN ||
    caseRecord.status !== CASE_STATUSES.UNDER_REVIEW ||
    caseRecord.reviewLevel !== REVIEW_LEVELS.SUPER_ADMIN
  ) {
    throw new CaseServiceError(
      "Only Super Admin can forward a case for official approval.",
      403,
    );
  }

  const now = new Date();

  const updatedCase = await Case.findOneAndUpdate(
    {
      _id: caseId,
      status: CASE_STATUSES.UNDER_REVIEW,
      reviewLevel: REVIEW_LEVELS.SUPER_ADMIN,
      assignedTo: getUserObjectId(reviewer),
      officialApprovalStatus: OFFICIAL_APPROVAL_STATUSES.NOT_FORWARDED,
    },
    {
      $set: {
        status: CASE_STATUSES.CLOSED,
        reviewLevel: null,
        assignedTo: null,
        administrativeReviewStatus: ADMINISTRATIVE_REVIEW_STATUSES.COMPLETED,
        officialApprovalStatus: OFFICIAL_APPROVAL_STATUSES.FORWARDED,
      },
      $push: {
        history: {
          performedBy: getUserObjectId(reviewer),
          action: "officially_forwarded",
          comments: `Destination: ${destination}. ${comments}`,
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
      "The case could not be forwarded. Refresh and try again.",
      409,
    );
  }

  return updatedCase;
};

/**
 * Reopen a case after administrative review completion.
 * Only Super Admin can reopen it.
 *
 * Cases already forwarded for official approval cannot
 * be reopened through this administrative workflow.
 */
export const reopenCase = async (
  caseId: string,
  superAdminId: string,
  reason: string,
) => {
  validateObjectId(caseId);
  validateUserId(superAdminId);

  const superAdmin = await User.findOne({
    _id: superAdminId,
    role: USER_ROLES.SUPER_ADMIN,
    isActive: true,
  });

  if (!superAdmin) {
    throw new CaseServiceError("Active Super Admin account required.", 403);
  }

  const caseRecord = await Case.findById(caseId);

  if (!caseRecord) {
    throw new CaseServiceError("Case not found.", 404);
  }

  if (
    caseRecord.status !== CASE_STATUSES.CLOSED ||
    caseRecord.administrativeReviewStatus !==
      ADMINISTRATIVE_REVIEW_STATUSES.COMPLETED ||
    caseRecord.officialApprovalStatus !==
      OFFICIAL_APPROVAL_STATUSES.NOT_FORWARDED
  ) {
    throw new CaseServiceError(
      "Only completed cases not yet forwarded for official approval can be reopened.",
      400,
    );
  }

  const now = new Date();

  const updatedCase = await Case.findOneAndUpdate(
    {
      _id: caseId,
      status: CASE_STATUSES.CLOSED,
      administrativeReviewStatus: ADMINISTRATIVE_REVIEW_STATUSES.COMPLETED,
      officialApprovalStatus: OFFICIAL_APPROVAL_STATUSES.NOT_FORWARDED,
    },
    {
      $set: {
        status: CASE_STATUSES.UNDER_REVIEW,
        reviewLevel: REVIEW_LEVELS.SUPER_ADMIN,
        assignedTo: superAdmin._id,
        administrativeReviewStatus: ADMINISTRATIVE_REVIEW_STATUSES.IN_PROGRESS,
      },
      $push: {
        reopenHistory: {
          reopenedBy: superAdmin._id,
          reason,
          reopenedAt: now,
        },
        history: {
          performedBy: superAdmin._id,
          action: "reopened",
          comments: reason,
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
      "The case could not be reopened. Refresh and try again.",
      409,
    );
  }

  return updatedCase;
};

/**
 * Get the activity history of a POR case.
 * Access follows the same hierarchy as case viewing.
 */
export const getCaseHistory = async (caseId: string, userId: string) => {
  validateObjectId(caseId);

  const accessFilter = await getCaseAccessFilter(userId);

  const caseRecord = await Case.findOne({
    _id: caseId,
    ...accessFilter,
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
