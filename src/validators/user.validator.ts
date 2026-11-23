
import { z } from "zod";

import { USER_ROLES } from "../types/user.types.js";

// ========================================
// Create User Validation
// ========================================

export const createUserSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, "Name must contain at least 2 characters.")
      .max(100, "Name cannot exceed 100 characters."),

    email: z
      .string()
      .trim()
      .email("Please provide a valid email address.")
      .max(254)
      .transform((value) => value.toLowerCase()),

    password: z
      .string()
      .min(12, "Password must contain at least 12 characters.")
      .max(128),

    role: z.enum([
      USER_ROLES.ADMIN,
      USER_ROLES.MODERATOR,
      USER_ROLES.DATA_ENTRY,
    ]),

    adminId: z.string().optional(),

    moderatorId: z.string().optional(),
  })
  .strict();

// ========================================
// Update User Validation
// ========================================

export const updateUserSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2)
      .max(100)
      .optional(),

    email: z
      .string()
      .trim()
      .email()
      .max(254)
      .transform((value) => value.toLowerCase())
      .optional(),

    adminId: z.string().optional(),

    moderatorId: z.string().optional(),
  })
  .strict()
  .refine(
    (data) => Object.keys(data).length > 0,
    "At least one field must be provided."
  );

// ========================================
// Update User Status Validation
// ========================================

export const updateUserStatusSchema = z
  .object({
    isActive: z.boolean(),
  })
  .strict();
