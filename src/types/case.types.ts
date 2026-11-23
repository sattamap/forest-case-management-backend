import type { Types } from "mongoose";

// ========================================
// Case Status
// ========================================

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

// ========================================
// Case Interface
// ========================================

export interface ICase {
  createdBy: Types.ObjectId;
  assignedTo: Types.ObjectId | null;

  formData: Record<string, unknown>;
  formVersion: number;

  status: CaseStatus;
  submittedAt: Date | null;
}