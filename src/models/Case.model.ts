import mongoose, { Schema, Document } from "mongoose";

import { CASE_STATUSES } from "../types/case.types.js";
import type { ICase } from "../types/case.types.js";

// ========================================
// Case Document Interface
// ========================================

export interface ICaseDocument extends ICase, Document {}

// ========================================
// Case Schema
// ========================================

const caseSchema = new Schema<ICaseDocument>(
  {
    createdBy: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      immutable: true,
    },

    assignedTo: {
      type: Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },

    formData: {
      type: Schema.Types.Mixed,
      required: true,
      default: {},
    },

    formVersion: {
      type: Number,
      required: true,
      default: 1,
      min: 1,
    },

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
  },
  {
    timestamps: true,
  }
);

// ========================================
// Indexes
// ========================================

// Find cases created by a particular user.
caseSchema.index({ createdBy: 1, createdAt: -1 });

// Find cases assigned to an officer.
caseSchema.index({ assignedTo: 1, status: 1 });

// Filter cases by status.
caseSchema.index({ status: 1, createdAt: -1 });

// ========================================
// Model
// ========================================

const Case = mongoose.model<ICaseDocument>(
  "Case",
  caseSchema
);

export default Case;