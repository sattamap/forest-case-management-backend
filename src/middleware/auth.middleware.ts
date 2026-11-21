import type { Request, Response, NextFunction } from "express";
import { Types } from "mongoose";

import User from "../models/User.model.js";
import { verifyAccessToken } from "../utils/token.utils.js";


export const protect = async (
  req: Request,
  res: Response,
  next: NextFunction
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
      "_id name email role isActive"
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