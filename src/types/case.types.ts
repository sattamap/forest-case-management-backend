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

export interface ICaseReviewHistory {
  reviewedBy: Types.ObjectId;

  action: "review_started" | "returned";

  comments: string;

  reviewedAt: Date;
}

export type CaseStatus = (typeof CASE_STATUSES)[keyof typeof CASE_STATUSES];

export interface ICase {
  createdBy: Types.ObjectId;
  assignedTo: Types.ObjectId | null;

  formData: PORFormData;
  formVersion: number;

  status: CaseStatus;
  submittedAt: Date | null;

  reviewHistory: ICaseReviewHistory[];
}
