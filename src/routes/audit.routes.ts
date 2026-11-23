
import { Router } from "express";

import { getAuditLogsController } from "../controllers/user.controller.js";

import { protect } from "../middleware/auth.middleware.js";
import { authorize } from "../middleware/role.middleware.js";

import { USER_ROLES } from "../types/user.types.js";

const router = Router();

// Only Super Admin can view audit logs.
router.use(
  protect,
  authorize(USER_ROLES.SUPER_ADMIN)
);

// Get audit logs
router.get("/", getAuditLogsController);

export default router;
