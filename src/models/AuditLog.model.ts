
import mongoose, { Schema, Document } from "mongoose";
import { USER_ROLES } from "../types/user.types.js";
import type { UserRole } from "../types/user.types.js";

// ========================================
// Audit Action Types
// ========================================

export const AUDIT_ACTIONS = {
  USER_CREATED: "USER_CREATED",
  USER_UPDATED: "USER_UPDATED",
  USER_REASSIGNED: "USER_REASSIGNED",
  USER_ACTIVATED: "USER_ACTIVATED",
  USER_DEACTIVATED: "USER_DEACTIVATED",
} as const;

export type AuditAction =
  (typeof AUDIT_ACTIONS)[keyof typeof AUDIT_ACTIONS];

// ========================================
// Audit Log Interface
// ========================================

export interface IAuditLog extends Document {
  actorId: mongoose.Types.ObjectId;
  actorRole: UserRole;
  action: AuditAction;
  entityType: string;
  entityId: mongoose.Types.ObjectId;
  description: string;
  changes?: Record<string, unknown>;
  ipAddress?: string;
  userAgent?: string;
  createdAt: Date;
}

// ========================================
// Audit Log Schema
// ========================================

const auditLogSchema = new Schema<IAuditLog>(
  {
    actorId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      immutable: true,
    },

    actorRole: {
      type: String,
      enum: Object.values(USER_ROLES),
      required: true,
      immutable: true,
    },

    action: {
      type: String,
      enum: Object.values(AUDIT_ACTIONS),
      required: true,
      immutable: true,
    },

    entityType: {
      type: String,
      required: true,
      immutable: true,
    },

    entityId: {
      type: Schema.Types.ObjectId,
      required: true,
      immutable: true,
    },

    description: {
      type: String,
      required: true,
      maxlength: 500,
      immutable: true,
    },

    changes: {
      type: Schema.Types.Mixed,
      default: undefined,
      immutable: true,
    },

    ipAddress: {
      type: String,
      maxlength: 100,
      immutable: true,
    },

    userAgent: {
      type: String,
      maxlength: 500,
      immutable: true,
    },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
    versionKey: false,
  }
);

// ========================================
// Indexes
// ========================================

auditLogSchema.index({ actorId: 1, createdAt: -1 });
auditLogSchema.index({ entityType: 1, entityId: 1, createdAt: -1 });
auditLogSchema.index({ action: 1, createdAt: -1 });
auditLogSchema.index({ createdAt: -1 });

const AuditLog = mongoose.model<IAuditLog>(
  "AuditLog",
  auditLogSchema
);

export default AuditLog;
