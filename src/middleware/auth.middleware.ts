import type { Request, Response, NextFunction } from "express";
import { Types } from "mongoose";
import { authConfig } from "../config/auth.js";

import User from "../models/User.model.js";
import { verifyAccessToken } from "../utils/token.utils.js";

export const protect = async (
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const token = req.cookies?.fcms_access_token;

    if (!token) {
      res.status(401).json({
        success: false,
        message: "Authentication required. Please log in.",
      });
      return;
    }

    const decoded = verifyAccessToken(token);

    if (
      typeof decoded === "string" ||
      typeof decoded.userId !== "string" ||
      !Types.ObjectId.isValid(decoded.userId)
    ) {
      res.status(401).json({
        success: false,
        message: "Invalid access token.",
      });
      return;
    }

    const user = await User.findById(decoded.userId).select(
      "_id name email role isActive",
    );

    if (!user || !user.isActive) {
      res.status(401).json({
        success: false,
        message: "Your account is unavailable. Please log in again.",
      });
      return;
    }

    req.user = {
      id: user._id.toString(),
      name: user.name,
      email: user.email,
      role: user.role,
    };

    next();
  } catch (error) {
    res.status(401).json({
      success: false,
      message: "Invalid or expired access token.",
    });
  }
};

export const optionalProtect = async (
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const accessToken = req.cookies?.[authConfig.accessTokenCookieName];

    const refreshToken = req.cookies?.[authConfig.refreshTokenCookieName];

    // No session cookies: this is a normal logged-out state.
    if (!accessToken && !refreshToken) {
      next();
      return;
    }

    // A refresh token exists, so let the Axios interceptor
    // attempt to refresh the access token.
    if (!accessToken && refreshToken) {
      res.status(401).json({
        success: false,
        message: "Access token is required.",
      });
      return;
    }

    const decoded = verifyAccessToken(accessToken);

    if (
      typeof decoded === "string" ||
      typeof decoded.userId !== "string" ||
      !Types.ObjectId.isValid(decoded.userId)
    ) {
      res.status(401).json({
        success: false,
        message: "Invalid access token.",
      });
      return;
    }

    const user = await User.findById(decoded.userId).select(
      "_id name email role isActive",
    );

    if (!user || !user.isActive) {
      res.status(401).json({
        success: false,
        message: "Your account is unavailable. Please log in again.",
      });
      return;
    }

    req.user = {
      id: user._id.toString(),
      name: user.name,
      email: user.email,
      role: user.role,
    };

    next();
  } catch {
    res.status(401).json({
      success: false,
      message: "Invalid or expired access token.",
    });
  }
};
