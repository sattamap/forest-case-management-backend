
import mongoose from "mongoose";

import AuditLog from "../models/AuditLog.model.js";
import type { AuditAction } from "../models/AuditLog.model.js";

import type { UserRole } from "../types/user.types.js";

// ========================================
// Create Audit Log
// ========================================

interface CreateAuditLogInput {
  actorId: string;
  actorRole: UserRole;
  action: AuditAction;
  entityType: string;
  entityId: string;
  description: string;
  changes?: Record<string, unknown>;
  ipAddress?: string;
  userAgent?: string;
}

export const createAuditLog = async (
  input: CreateAuditLogInput
) => {
  return AuditLog.create({
    actorId: new mongoose.Types.ObjectId(input.actorId),
    actorRole: input.actorRole,
    action: input.action,
    entityType: input.entityType,
    entityId: new mongoose.Types.ObjectId(input.entityId),
    description: input.description,
    changes: input.changes,
    ipAddress: input.ipAddress,
    userAgent: input.userAgent,
  });
};

// ========================================
// Get Audit Logs
// ========================================

interface GetAuditLogsOptions {
  page?: number;
  limit?: number;
  actorId?: string;
  action?: AuditAction;
  entityId?: string;
}

export const getAuditLogs = async (
  options: GetAuditLogsOptions
) => {
  const page = Math.max(1, options.page ?? 1);
  const limit = Math.min(100, Math.max(1, options.limit ?? 20));

  const filter: Record<string, unknown> = {};

  if (options.actorId) {
    filter.actorId = options.actorId;
  }

  if (options.action) {
    filter.action = options.action;
  }

  if (options.entityId) {
    filter.entityId = options.entityId;
  }

  const [logs, total] = await Promise.all([
    AuditLog.find(filter)
      .populate("actorId", "name email role")
      .sort({ createdAt: -1, _id: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),

    AuditLog.countDocuments(filter),
  ]);

  return {
    logs,
    pagination: {
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    },
  };
};
