import mongoose, { Schema, Document } from "mongoose";

import { CASE_STATUSES } from "../types/case.types.js";
import type { ICase } from "../types/case.types.js";

export interface ICaseDocument extends ICase, Document {}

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

const caseSchema = new Schema<ICaseDocument>(
  {
    // User who originally created the POR case.
    createdBy: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      immutable: true,
    },

    // Officer currently assigned to handle the case.
    assignedTo: {
      type: Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },

    // Complete Bangladesh Form No. 1646 data.
    // The structure is validated by Zod before saving.
    formData: {
      type: Schema.Types.Mixed,
      required: true,
    },

    // Version of the POR form structure.
    formVersion: {
      type: Number,
      required: true,
      default: 1,
      min: 1,
    },

    // Case workflow status.
    status: {
      type: String,
      enum: Object.values(CASE_STATUSES),
      default: CASE_STATUSES.DRAFT,
      required: true,
    },

    // Date and time when the case is formally submitted.
    submittedAt: {
      type: Date,
      default: null,
    },
    reviewHistory: {
      type: [caseReviewHistorySchema],
      default: [],
    },
  },
  {
    timestamps: true,
  },
);

// Indexes for common case queries.
caseSchema.index({ createdBy: 1, createdAt: -1 });

caseSchema.index({ assignedTo: 1, status: 1 });

caseSchema.index({ status: 1, createdAt: -1 });

const Case = mongoose.model<ICaseDocument>("Case", caseSchema);

export default Case;
