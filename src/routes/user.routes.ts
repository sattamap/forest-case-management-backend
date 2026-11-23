
import { Router } from "express";

import {
  createUserController,
  getAllUsersController,
  getUserController,
  updateUserController,
  updateUserStatusController,
} from "../controllers/user.controller.js";

import { protect } from "../middleware/auth.middleware.js";
import { authorize } from "../middleware/role.middleware.js";

import { USER_ROLES } from "../types/user.types.js";

const router = Router();

// All user-management endpoints require Super Admin access.
router.use(
  protect,
  authorize(USER_ROLES.SUPER_ADMIN)
);

// Create a user
router.post("/", createUserController);

// Get all users
router.get("/", getAllUsersController);

// Get a single user
router.get("/:id", getUserController);

// Update user information and assignments
router.patch("/:id", updateUserController);

// Activate or deactivate a user
router.patch("/:id/status", updateUserStatusController);

export default router;
