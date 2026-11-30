
import type { Types } from "mongoose";
import type { PORFormData } from "./por.types.js";

/**
 * Main POR case workflow statuses.
 */
export const CASE_STATUSES = {
  DRAFT: "draft",
  SUBMITTED: "submitted",
  UNDER_REVIEW: "under_review",
  RETURNED: "returned",
  APPROVED: "approved",
  CLOSED: "closed",
} as const;

export type CaseStatus =
  (typeof CASE_STATUSES)[keyof typeof CASE_STATUSES];

/**
 * Current review level.
 */
export const REVIEW_LEVELS = {
  MODERATOR: "moderator",
  ADMIN: "admin",
  SUPER_ADMIN: "super_admin",
} as const;

export type ReviewLevel =
  (typeof REVIEW_LEVELS)[keyof typeof REVIEW_LEVELS];

/**
 * Internal administrative review status.
 */
export const ADMINISTRATIVE_REVIEW_STATUSES = {
  PENDING: "pending",
  IN_PROGRESS: "in_progress",
  RETURNED: "returned",
  COMPLETED: "completed",
} as const;

export type AdministrativeReviewStatus =
  (typeof ADMINISTRATIVE_REVIEW_STATUSES)[keyof typeof ADMINISTRATIVE_REVIEW_STATUSES];

/**
 * Separate official approval status.
 */
export const OFFICIAL_APPROVAL_STATUSES = {
  NOT_FORWARDED: "not_forwarded",
  FORWARDED: "forwarded",
  APPROVED: "approved",
  REJECTED: "rejected",
} as const;

export type OfficialApprovalStatus =
  (typeof OFFICIAL_APPROVAL_STATUSES)[keyof typeof OFFICIAL_APPROVAL_STATUSES];

/**
 * Existing Moderator review history.
 * Retained for backward compatibility.
 */
export interface ICaseReviewHistory {
  reviewedBy: Types.ObjectId;
  action: "review_started" | "returned";
  comments: string;
  reviewedAt: Date;
}

/**
 * Unified case activity history.
 */
export interface ICaseHistory {
  performedBy: Types.ObjectId;

  action:
    | "created"
    | "updated"
    | "submitted"
    | "review_started"
    | "returned"
    | "resubmitted"
    | "forwarded"
    | "administrative_review_completed"
    | "officially_forwarded"
    | "reopened";

  comments: string;
  performedAt: Date;
}

/**
 * Record of a completed case being reopened.
 */
export interface ICaseReopenHistory {
  reopenedBy: Types.ObjectId;
  reason: string;
  reopenedAt: Date;
}

/**
 * Main case interface.
 */
export interface ICase {
  createdBy: Types.ObjectId;
  assignedTo: Types.ObjectId | null;

  formData: PORFormData;
  formVersion: number;

  status: CaseStatus;
  submittedAt: Date | null;

  // Current officer level responsible for review.
  reviewLevel: ReviewLevel | null;

  // Internal administrative review.
  administrativeReviewStatus: AdministrativeReviewStatus;

  // Separate official approval process.
  officialApprovalStatus: OfficialApprovalStatus;

  // Existing review history.
  reviewHistory: ICaseReviewHistory[];

  // Unified activity history.
  history: ICaseHistory[];

  // Reopening history.
  reopenHistory: ICaseReopenHistory[];
}
