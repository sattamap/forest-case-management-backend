import { Router } from "express";

import {
  login,
  refresh,
  logout,
  getMe,
} from "../controllers/auth.controller.js";

import { protect, optionalProtect } from "../middleware/auth.middleware.js";
import { authorize } from "../middleware/role.middleware.js";

import { USER_ROLES } from "../types/user.types.js";

const router = Router();

// ========================================
// Public Authentication Routes
// ========================================

// Login
router.post("/login", login);

// Refresh access token
router.post("/refresh", refresh);

// Logout
router.post("/logout", logout);

// ========================================
// Protected Authentication Routes
// ========================================

// Get currently logged-in user
router.get("/me", optionalProtect, getMe);

// Super Admin-only test route
router.get(
  "/super-admin-test",
  protect,
  authorize(USER_ROLES.SUPER_ADMIN),
  (_req, res) => {
    res.status(200).json({
      success: true,
      message: "Welcome, Super Admin! Access granted.",
    });
  },
);

export default router;
