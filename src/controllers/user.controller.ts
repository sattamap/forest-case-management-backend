import type { Request, Response } from "express";

import {
  createUser,
  getAllUsers,
  getUserById,
  updateUser,
  updateUserStatus,
  UserServiceError,
} from "../services/user.service.js";

import {
  createUserSchema,
  updateUserSchema,
  updateUserStatusSchema,
} from "../validators/user.validator.js";

import { USER_ROLES } from "../types/user.types.js";

// ========================================
// Error Response Helper
// ========================================

const handleError = (res: Response, error: unknown): void => {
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

const getUserId = (req: Request): string | null => {
  const id = req.params.id;

  if (!id || typeof id !== "string") {
    return null;
  }

  return id;
};

// ========================================
// Create User
// ========================================

export const createUserController = async (
  req: Request,
  res: Response,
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
  res: Response,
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
      (typeof role !== "string" || !validRoles.includes(role as never))
    ) {
      res.status(400).json({
        success: false,
        message: "Invalid user role.",
      });
      return;
    }

    if (status !== undefined && status !== "active" && status !== "inactive") {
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
        status === "active" ? true : status === "inactive" ? false : undefined,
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
  res: Response,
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
  res: Response,
): Promise<void> => {
  try {
    const validation = updateUserSchema.safeParse(req.body);

    if (!validation.success) {
      res.status(400).json({
        success: false,
        message: "Validation failed.",
        errors: validation.error.flatten().fieldErrors,
      });
      return;
    }

    const userId = getUserId(req);

    if (!userId) {
      res.status(400).json({
        success: false,
        message: "A valid user ID is required.",
      });
      return;
    }

    const user = await updateUser(userId, validation.data);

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
  res: Response,
): Promise<void> => {
  try {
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

    const userId = getUserId(req);

    if (!userId) {
      res.status(400).json({
        success: false,
        message: "A valid user ID is required.",
      });
      return;
    }

    const user = await updateUserStatus(
      userId,
      validation.data.isActive,
      req.user.id,
    );

    res.status(200).json({
      success: true,
      message: "User status updated successfully.",
      data: { user },
    });
  } catch (error) {
    handleError(res, error);
  }
};
