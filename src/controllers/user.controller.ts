
import type { Request, Response } from "express";
import mongoose from "mongoose";

import {
  createUser,
  getAllUsers,
  getUserById,
  updateUser,
  updateUserStatus,
  UserServiceError,
} from "../services/user.service.js";

import {
  createAuditLog,
  getAuditLogs,
} from "../services/audit.service.js";

import {
  AUDIT_ACTIONS,
} from "../models/AuditLog.model.js";

import {
  createUserSchema,
  updateUserSchema,
  updateUserStatusSchema,
} from "../validators/user.validator.js";

import { USER_ROLES } from "../types/user.types.js";

// ========================================
// Error Response Helper
// ========================================

const handleError = (
  res: Response,
  error: unknown
): void => {
  if (error instanceof UserServiceError) {
    res.status(error.statusCode).json({
      success: false,
      message: error.message,
    });
    return;
  }

  // MongoDB duplicate-key error
  if (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === 11000
  ) {
    res.status(409).json({
      success: false,
      message: "An account with this email already exists.",
    });
    return;
  }

  console.error("User management error:", error);

  res.status(500).json({
    success: false,
    message: "An unexpected server error occurred.",
  });
};

// ========================================
// Get User ID Helper
// ========================================

const getUserId = (req: Request): string | null => {
  const id = req.params.id;

  if (!id || typeof id !== "string") {
    return null;
  }

  return id;
};

// ========================================
// Record User Audit Helper
// ========================================

const recordUserAudit = async (
  req: Request,
  input: {
    action: (typeof AUDIT_ACTIONS)[keyof typeof AUDIT_ACTIONS];
    entityId: string;
    description: string;
    changes?: Record<string, unknown>;
  }
): Promise<void> => {
  if (!req.user) {
    throw new Error("Authenticated user information is missing.");
  }

  await createAuditLog({
    actorId: req.user.id,
    actorRole: req.user.role,
    action: input.action,
    entityType: "User",
    entityId: input.entityId,
    description: input.description,
    changes: input.changes,
    ipAddress: req.ip,
    userAgent: req.get("user-agent")?.slice(0, 500),
  });
};

// ========================================
// Create User
// ========================================

export const createUserController = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    const validation = createUserSchema.safeParse(req.body);

    if (!validation.success) {
      res.status(400).json({
        success: false,
        message: "Validation failed.",
        errors: validation.error.flatten().fieldErrors,
      });
      return;
    }

    const user = await createUser(validation.data);

    await recordUserAudit(req, {
      action: AUDIT_ACTIONS.USER_CREATED,
      entityId: user._id.toString(),
      description: `Created a new ${user.role.replace("_", " ")} account.`,
      changes: {
        name: user.name,
        email: user.email,
        role: user.role,
        adminId: user.adminId?.toString() ?? null,
        moderatorId: user.moderatorId?.toString() ?? null,
      },
    });

    res.status(201).json({
      success: true,
      message: "User created successfully.",
      data: { user },
    });
  } catch (error) {
    handleError(res, error);
  }
};

// ========================================
// Get All Users
// ========================================

export const getAllUsersController = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    const page = Number(req.query.page ?? 1);
    const limit = Number(req.query.limit ?? 10);

    if (
      !Number.isInteger(page) ||
      !Number.isInteger(limit) ||
      page < 1 ||
      limit < 1 ||
      limit > 100
    ) {
      res.status(400).json({
        success: false,
        message: "Invalid pagination parameters.",
      });
      return;
    }

    const role = req.query.role;
    const status = req.query.status;

    const validRoles = Object.values(USER_ROLES);

    if (
      role !== undefined &&
      (
        typeof role !== "string" ||
        !validRoles.includes(role as (typeof validRoles)[number])
      )
    ) {
      res.status(400).json({
        success: false,
        message: "Invalid user role.",
      });
      return;
    }

    if (
      status !== undefined &&
      status !== "active" &&
      status !== "inactive"
    ) {
      res.status(400).json({
        success: false,
        message: "Status must be active or inactive.",
      });
      return;
    }

    const result = await getAllUsers({
      page,
      limit,
      role: role as (typeof validRoles)[number] | undefined,
      isActive:
        status === "active"
          ? true
          : status === "inactive"
            ? false
            : undefined,
    });

    res.status(200).json({
      success: true,
      data: result.users,
      pagination: result.pagination,
    });
  } catch (error) {
    handleError(res, error);
  }
};

// ========================================
// Get Single User
// ========================================

export const getUserController = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    const userId = getUserId(req);

    if (!userId) {
      res.status(400).json({
        success: false,
        message: "A valid user ID is required.",
      });
      return;
    }

    const user = await getUserById(userId);

    res.status(200).json({
      success: true,
      data: { user },
    });
  } catch (error) {
    handleError(res, error);
  }
};

// ========================================
// Update User
// ========================================

export const updateUserController = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    const userId = getUserId(req);

    if (!userId) {
      res.status(400).json({
        success: false,
        message: "A valid user ID is required.",
      });
      return;
    }

    const validation = updateUserSchema.safeParse(req.body);

    if (!validation.success) {
      res.status(400).json({
        success: false,
        message: "Validation failed.",
        errors: validation.error.flatten().fieldErrors,
      });
      return;
    }

    // Get the existing user before updating.
    const previousUser = await getUserById(userId);

    // Perform the update.
    const user = await updateUser(userId, validation.data);

    const isReassignment =
      validation.data.adminId !== undefined ||
      validation.data.moderatorId !== undefined;

    const changes: Record<string, unknown> = {};

    // Record name changes.
    if (validation.data.name !== undefined) {
      changes.name = {
        before: previousUser.name,
        after: user.name,
      };
    }

    // Record email changes.
    if (validation.data.email !== undefined) {
      changes.email = {
        before: previousUser.email,
        after: user.email,
      };
    }

    // Record Admin assignment changes.
    if (validation.data.adminId !== undefined) {
      changes.adminId = {
        before:
          previousUser.adminId instanceof mongoose.Types.ObjectId
            ? previousUser.adminId.toString()
            : null,

        after:
          user.adminId instanceof mongoose.Types.ObjectId
            ? user.adminId.toString()
            : null,
      };
    }

    // Record Moderator assignment changes.
    if (validation.data.moderatorId !== undefined) {
      changes.moderatorId = {
        before:
          previousUser.moderatorId instanceof mongoose.Types.ObjectId
            ? previousUser.moderatorId.toString()
            : null,

        after:
          user.moderatorId instanceof mongoose.Types.ObjectId
            ? user.moderatorId.toString()
            : null,
      };
    }

    // Create audit record.
    await recordUserAudit(req, {
      action: isReassignment
        ? AUDIT_ACTIONS.USER_REASSIGNED
        : AUDIT_ACTIONS.USER_UPDATED,

      entityId: userId,

      description: isReassignment
        ? `Reassigned ${user.role.replace("_", " ")}.`
        : `Updated ${user.role.replace("_", " ")} account information.`,

      changes,
    });

    res.status(200).json({
      success: true,
      message: "User updated successfully.",
      data: { user },
    });
  } catch (error) {
    handleError(res, error);
  }
};

// ========================================
// Update User Status
// ========================================

export const updateUserStatusController = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    const userId = getUserId(req);

    if (!userId) {
      res.status(400).json({
        success: false,
        message: "A valid user ID is required.",
      });
      return;
    }

    const validation = updateUserStatusSchema.safeParse(req.body);

    if (!validation.success) {
      res.status(400).json({
        success: false,
        message: "Please provide a valid account status.",
      });
      return;
    }

    if (!req.user) {
      res.status(401).json({
        success: false,
        message: "Authentication required.",
      });
      return;
    }

    // Get previous status before updating.
    const previousUser = await getUserById(userId);

    // Update user status.
    const user = await updateUserStatus(
      userId,
      validation.data.isActive,
      req.user.id
    );

    // Record audit only if the status actually changed.
    if (previousUser.isActive !== user.isActive) {
      await recordUserAudit(req, {
        action: user.isActive
          ? AUDIT_ACTIONS.USER_ACTIVATED
          : AUDIT_ACTIONS.USER_DEACTIVATED,

        entityId: userId,

        description: user.isActive
          ? "User account activated."
          : "User account deactivated.",

        changes: {
          isActive: {
            before: previousUser.isActive,
            after: user.isActive,
          },
        },
      });
    }

    res.status(200).json({
      success: true,
      message: "User status updated successfully.",
      data: { user },
    });
  } catch (error) {
    handleError(res, error);
  }
};

// ========================================
// Get Audit Logs
// ========================================

export const getAuditLogsController = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    const page = Number(req.query.page ?? 1);
    const limit = Number(req.query.limit ?? 20);

    if (
      !Number.isInteger(page) ||
      !Number.isInteger(limit) ||
      page < 1 ||
      limit < 1 ||
      limit > 100
    ) {
      res.status(400).json({
        success: false,
        message: "Invalid pagination parameters.",
      });
      return;
    }

    const { actorId, entityId, action } = req.query;

    const validActions = Object.values(AUDIT_ACTIONS);

    if (
      action !== undefined &&
      (
        typeof action !== "string" ||
        !validActions.includes(
          action as (typeof validActions)[number]
        )
      )
    ) {
      res.status(400).json({
        success: false,
        message: "Invalid audit action.",
      });
      return;
    }

    if (
      actorId !== undefined &&
      (
        typeof actorId !== "string" ||
        !mongoose.Types.ObjectId.isValid(actorId)
      )
    ) {
      res.status(400).json({
        success: false,
        message: "Invalid actor ID.",
      });
      return;
    }

    if (
      entityId !== undefined &&
      (
        typeof entityId !== "string" ||
        !mongoose.Types.ObjectId.isValid(entityId)
      )
    ) {
      res.status(400).json({
        success: false,
        message: "Invalid entity ID.",
      });
      return;
    }

    const result = await getAuditLogs({
      page,
      limit,
      actorId: actorId as string | undefined,
      entityId: entityId as string | undefined,
      action: action as
        | (typeof validActions)[number]
        | undefined,
    });

    res.status(200).json({
      success: true,
      data: result.logs,
      pagination: result.pagination,
    });
  } catch (error) {
    handleError(res, error);
  }
};
