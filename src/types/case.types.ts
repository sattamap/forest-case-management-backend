
import type { Types } from "mongoose";
import type { PORFormData } from "./por.types.js";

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
 * Existing Moderator review history.
 * Kept for backward compatibility with Lessons 19 and 20.
 */
export interface ICaseReviewHistory {
  reviewedBy: Types.ObjectId;
  action: "review_started" | "returned";
  comments: string;
  reviewedAt: Date;
}

/**
 * Unified case history.
 * Records important actions throughout the case lifecycle.
 */
export interface ICaseHistory {
  performedBy: Types.ObjectId;

  action:
    | "created"
    | "updated"
    | "submitted"
    | "review_started"
    | "returned"
    | "resubmitted";

  comments: string;
  performedAt: Date;
}

export interface ICase {
  createdBy: Types.ObjectId;
  assignedTo: Types.ObjectId | null;

  formData: PORFormData;
  formVersion: number;

  status: CaseStatus;
  submittedAt: Date | null;

  // Existing review-specific history.
  reviewHistory: ICaseReviewHistory[];

  // New unified case lifecycle history.
  history: ICaseHistory[];
}
