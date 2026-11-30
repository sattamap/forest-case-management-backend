
import mongoose, {
  Schema,
  type HydratedDocument,
} from "mongoose";

import {
  CASE_STATUSES,
  REVIEW_LEVELS,
  ADMINISTRATIVE_REVIEW_STATUSES,
  OFFICIAL_APPROVAL_STATUSES,
} from "../types/case.types.js";

import type { ICase } from "../types/case.types.js";

// Mongoose hydrated document type.
export type ICaseDocument = HydratedDocument<ICase>;

/**
 * Existing Moderator review history schema.
 */
const caseReviewHistorySchema = new Schema(
  {
    reviewedBy: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    action: {
      type: String,
      enum: ["review_started", "returned"],
      required: true,
    },

    comments: {
      type: String,
      trim: true,
      default: "",
    },

    reviewedAt: {
      type: Date,
      required: true,
      default: Date.now,
    },
  },
  { _id: false },
);

/**
 * Unified case activity history schema.
 */
const caseHistorySchema = new Schema(
  {
    performedBy: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    action: {
      type: String,
      enum: [
        "created",
        "updated",
        "submitted",
        "review_started",
        "returned",
        "resubmitted",
        "forwarded",
        "administrative_review_completed",
        "officially_forwarded",
        "reopened",
      ],
      required: true,
    },

    comments: {
      type: String,
      trim: true,
      default: "",
    },

    performedAt: {
      type: Date,
      required: true,
      default: Date.now,
    },
  },
  { _id: false },
);

/**
 * Case reopening history schema.
 */
const caseReopenHistorySchema = new Schema(
  {
    reopenedBy: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },

    reason: {
      type: String,
      required: true,
      trim: true,
    },

    reopenedAt: {
      type: Date,
      required: true,
      default: Date.now,
    },
  },
  { _id: false },
);

const caseSchema = new Schema<ICase>(
  {
    // Original Data Entry Officer.
    createdBy: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      immutable: true,
    },

    // Currently assigned officer.
    assignedTo: {
      type: Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },

    // Bangladesh Form No. 1646 data.
    formData: {
      type: Schema.Types.Mixed,
      required: true,
    },

    formVersion: {
      type: Number,
      required: true,
      default: 1,
      min: 1,
    },

    // Main workflow status.
    status: {
      type: String,
      enum: Object.values(CASE_STATUSES),
      default: CASE_STATUSES.DRAFT,
      required: true,
    },

    submittedAt: {
      type: Date,
      default: null,
    },

    // Current review level.
    reviewLevel: {
      type: String,
      enum: [...Object.values(REVIEW_LEVELS), null],
      default: null,
    },

    // Internal administrative review status.
    administrativeReviewStatus: {
      type: String,
      enum: Object.values(ADMINISTRATIVE_REVIEW_STATUSES),
      default: ADMINISTRATIVE_REVIEW_STATUSES.PENDING,
      required: true,
    },

    // Separate official approval status.
    officialApprovalStatus: {
      type: String,
      enum: Object.values(OFFICIAL_APPROVAL_STATUSES),
      default: OFFICIAL_APPROVAL_STATUSES.NOT_FORWARDED,
      required: true,
    },

    // Existing Moderator review history.
    reviewHistory: {
      type: [caseReviewHistorySchema],
      default: [],
    },

    // Unified case activity history.
    history: {
      type: [caseHistorySchema],
      default: [],
    },

    // Case reopening history.
    reopenHistory: {
      type: [caseReopenHistorySchema],
      default: [],
    },
  },
  {
    timestamps: true,
  },
);

// Common query indexes.
caseSchema.index({ createdBy: 1, createdAt: -1 });
caseSchema.index({ assignedTo: 1, status: 1 });
caseSchema.index({ status: 1, createdAt: -1 });

// Workflow indexes.
caseSchema.index({ reviewLevel: 1, status: 1 });
caseSchema.index({
  administrativeReviewStatus: 1,
  createdAt: -1,
});
caseSchema.index({
  officialApprovalStatus: 1,
  createdAt: -1,
});

const Case = mongoose.model<ICase>("Case", caseSchema);

export default Case;
