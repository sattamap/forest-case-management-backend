import mongoose from "mongoose";
import bcrypt from "bcryptjs";

import User from "../models/User.model.js";
import RefreshSession from "../models/RefreshSession.model.js";

import { USER_ROLES } from "../types/user.types.js";
import type { UserRole } from "../types/user.types.js";

// ========================================
// Service Error
// ========================================

export class UserServiceError extends Error {
  statusCode: number;

  constructor(message: string, statusCode = 400) {
    super(message);
    this.name = "UserServiceError";
    this.statusCode = statusCode;
  }
}

// ========================================
// Helper: Validate MongoDB ObjectId
// ========================================

const validateObjectId = (id: string): void => {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new UserServiceError("Invalid user ID.", 400);
  }
};

// ========================================
// Helper: Find Active User by Role
// ========================================

const findActiveUserByRole = async (
  id: string,
  role: UserRole,
  session?: mongoose.ClientSession,
) => {
  validateObjectId(id);

  const query = User.findOne({
    _id: id,
    role,
    isActive: true,
  });

  if (session) {
    query.session(session);
  }

  const user = await query;

  if (!user) {
    throw new UserServiceError(
      `The selected ${role.replace("_", " ")} does not exist or is inactive.`,
      400,
    );
  }

  return user;
};

// ========================================
// Create User
// ========================================

interface CreateUserInput {
  name: string;
  email: string;
  password: string;
  role: UserRole;
  adminId?: string;
  moderatorId?: string;
}

export const createUser = async (input: CreateUserInput) => {
  const email = input.email.trim().toLowerCase();

  const existingUser = await User.findOne({ email });

  if (existingUser) {
    throw new UserServiceError(
      "An account with this email already exists.",
      409,
    );
  }

  let parentId: mongoose.Types.ObjectId | null = null;
  let adminId: mongoose.Types.ObjectId | null = null;
  let moderatorId: mongoose.Types.ObjectId | null = null;

  // Admin: Super Admin is the immediate parent.
  if (input.role === USER_ROLES.ADMIN) {
    if (input.adminId || input.moderatorId) {
      throw new UserServiceError(
        "An Admin cannot be assigned to another Admin or Moderator.",
      );
    }

    const superAdmin = await User.findOne({
      role: USER_ROLES.SUPER_ADMIN,
      isActive: true,
    });

    if (!superAdmin) {
      throw new UserServiceError("No active Super Admin was found.", 500);
    }

    parentId = superAdmin._id;
  }

  // Moderator: Must belong to an active Admin.
  else if (input.role === USER_ROLES.MODERATOR) {
    if (!input.adminId || input.moderatorId) {
      throw new UserServiceError("Please select an Admin for this Moderator.");
    }

    const admin = await findActiveUserByRole(input.adminId, USER_ROLES.ADMIN);

    parentId = admin._id;
    adminId = admin._id;
  }

  // Data Entry Officer: Must belong to an active Moderator.
  else if (input.role === USER_ROLES.DATA_ENTRY) {
    if (!input.moderatorId || input.adminId) {
      throw new UserServiceError(
        "Please select a Moderator for this Data Entry Officer.",
      );
    }

    const moderator = await findActiveUserByRole(
      input.moderatorId,
      USER_ROLES.MODERATOR,
    );

    if (!moderator.adminId) {
      throw new UserServiceError(
        "The selected Moderator has no assigned Admin.",
      );
    }

    parentId = moderator._id;
    moderatorId = moderator._id;
    adminId = moderator.adminId;
  } else {
    throw new UserServiceError(
      "This user role cannot be created through this endpoint.",
    );
  }

  const passwordHash = await bcrypt.hash(input.password, 12);

  const user = await User.create({
    name: input.name.trim(),
    email,
    passwordHash,
    role: input.role,
    parentId,
    adminId,
    moderatorId,
    isActive: true,
  });

  return user;
};

// ========================================
// Get All Users
// ========================================

interface GetUsersOptions {
  page?: number;
  limit?: number;
  role?: UserRole;
  isActive?: boolean;
}

export const getAllUsers = async (options: GetUsersOptions) => {
  const page = Math.max(1, options.page ?? 1);
  const limit = Math.min(100, Math.max(1, options.limit ?? 10));

  const filter: Record<string, unknown> = {};

  if (options.role) {
    filter.role = options.role;
  }

  if (options.isActive !== undefined) {
    filter.isActive = options.isActive;
  }

  const [users, total] = await Promise.all([
    User.find(filter)
      .select("-passwordHash")
      .populate("parentId", "name email role")
      .populate("adminId", "name email role")
      .populate("moderatorId", "name email role")
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),

    User.countDocuments(filter),
  ]);

  return {
    users,
    pagination: {
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    },
  };
};

// ========================================
// Get Single User
// ========================================

export const getUserById = async (id: string) => {
  validateObjectId(id);

  const user = await User.findById(id)
    .select("-passwordHash")
    .populate("parentId", "name email role")
    .populate("adminId", "name email role")
    .populate("moderatorId", "name email role");

  if (!user) {
    throw new UserServiceError("User not found.", 404);
  }

  return user;
};

// ========================================
// Update User
// ========================================

interface UpdateUserInput {
  name?: string;
  email?: string;
  adminId?: string;
  moderatorId?: string;
}

export const updateUser = async (id: string, input: UpdateUserInput) => {
  validateObjectId(id);

  const session = await mongoose.startSession();

  try {
    await session.withTransaction(async () => {
      const user = await User.findById(id).session(session);

      if (!user) {
        throw new UserServiceError("User not found.", 404);
      }

      if (user.role === USER_ROLES.SUPER_ADMIN) {
        throw new UserServiceError(
          "Super Admin account changes are restricted.",
          403,
        );
      }

      // Update basic information.
      if (input.name !== undefined) {
        user.name = input.name.trim();
      }

      if (input.email !== undefined) {
        const email = input.email.trim().toLowerCase();

        const existingUser = await User.findOne({
          email,
          _id: { $ne: user._id },
        }).session(session);

        if (existingUser) {
          throw new UserServiceError(
            "An account with this email already exists.",
            409,
          );
        }

        user.email = email;
      }

      // ====================================
      // Reassign Moderator to another Admin
      // ====================================

      if (input.adminId !== undefined) {
        if (user.role !== USER_ROLES.MODERATOR) {
          throw new UserServiceError(
            "Only Moderators can be reassigned using adminId.",
          );
        }

        const admin = await findActiveUserByRole(
          input.adminId,
          USER_ROLES.ADMIN,
          session,
        );

        // Update Moderator relationship.
        user.adminId = admin._id;
        user.parentId = admin._id;

        // Update all Data Entry Officers under this Moderator.
        await User.updateMany(
          {
            moderatorId: user._id,
            role: USER_ROLES.DATA_ENTRY,
          },
          {
            $set: {
              adminId: admin._id,
            },
          },
          { session },
        );
      }

      // ====================================
      // Reassign Data Entry Officer to another Moderator
      // ====================================

      if (input.moderatorId !== undefined) {
        if (user.role !== USER_ROLES.DATA_ENTRY) {
          throw new UserServiceError(
            "Only Data Entry Officers can be reassigned using moderatorId.",
          );
        }

        const moderator = await findActiveUserByRole(
          input.moderatorId,
          USER_ROLES.MODERATOR,
          session,
        );

        if (!moderator.adminId) {
          throw new UserServiceError(
            "The selected Moderator has no assigned Admin.",
          );
        }

        // Verify that the Moderator's assigned Admin is active.
        const admin = await User.findOne({
          _id: moderator.adminId,
          role: USER_ROLES.ADMIN,
          isActive: true,
        }).session(session);

        if (!admin) {
          throw new UserServiceError(
            "The selected Moderator's Admin is unavailable.",
          );
        }

        // Update Data Entry Officer relationship.
        user.moderatorId = moderator._id;
        user.parentId = moderator._id;
        user.adminId = admin._id;
      }

      await user.save({ session });
    });
  } finally {
    await session.endSession();
  }

  // Return the updated user after the transaction commits.
  return getUserById(id);
};

// ========================================
// Update User Status
// ========================================

export const updateUserStatus = async (
  id: string,
  isActive: boolean,
  currentUserId: string,
) => {
  validateObjectId(id);

  const user = await User.findById(id);

  if (!user) {
    throw new UserServiceError("User not found.", 404);
  }

  // Prevent Super Admin from deactivating their own account.
  if (
    user.role === USER_ROLES.SUPER_ADMIN &&
    user._id.toString() === currentUserId &&
    !isActive
  ) {
    throw new UserServiceError(
      "You cannot deactivate your own Super Admin account.",
      403,
    );
  }

  // Super Admin accounts are not managed through this endpoint.
  if (user.role === USER_ROLES.SUPER_ADMIN) {
    throw new UserServiceError(
      "Super Admin account status cannot be changed through this endpoint.",
      403,
    );
  }

  user.isActive = isActive;

  await user.save();

  // Revoke all refresh sessions when the account is deactivated.
  if (!isActive) {
    await RefreshSession.updateMany(
      {
        userId: user._id,
        revokedAt: null,
      },
      {
        $set: { revokedAt: new Date() },
      },
    );
  }

  return {
    id: user._id.toString(),
    name: user.name,
    email: user.email,
    role: user.role,
    isActive: user.isActive,
  };
};
