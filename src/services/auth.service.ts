
import bcrypt from "bcryptjs";
import mongoose from "mongoose";


import User from "../models/User.model.js";
import RefreshSession from "../models/RefreshSession.model.js";

import {
  generateAccessToken,
  generateRefreshToken,
  hashToken,
  verifyRefreshToken,
} from "../utils/token.utils.js";

import type { UserRole } from "../types/user.types.js";

interface AuthTokens {
  accessToken: string;
  refreshToken: string;
}

interface SafeUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
}

export const loginUser = async (
  email: string,
  password: string
): Promise<{ user: SafeUser; tokens: AuthTokens }> => {
  const normalizedEmail = email.trim().toLowerCase();

  const user = await User.findOne({
    email: normalizedEmail,
  }).select("+passwordHash");

  // Use a generic error to avoid revealing whether an email exists.
  if (!user) {
    throw new Error("Invalid email or password.");
  }

  if (!user.isActive) {
    throw new Error("Your account is inactive.");
  }

  const passwordMatches = await bcrypt.compare(
    password,
    user.passwordHash
  );

  if (!passwordMatches) {
    throw new Error("Invalid email or password.");
  }

  const userId = user._id.toString();

  // Create a unique server-side refresh session.
  const sessionId = new mongoose.Types.ObjectId();

  const accessToken = generateAccessToken({
    userId,
    role: user.role,
  });

  const refreshToken = generateRefreshToken(
    userId,
    sessionId.toString()
  );

  await RefreshSession.create({
    _id: sessionId,
    userId: user._id,
    tokenHash: hashToken(refreshToken),
    expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
  });

  return {
    user: {
      id: userId,
      name: user.name,
      email: user.email,
      role: user.role,
    },
    tokens: {
      accessToken,
      refreshToken,
    },
  };
};

export const refreshUserTokens = async (
  refreshToken: string
): Promise<AuthTokens> => {
  const decoded = verifyRefreshToken(refreshToken);

  if (
    typeof decoded === "string" ||
    !decoded.sub ||
    !decoded.jti ||
    typeof decoded.userId !== "string"
  ) {
    throw new Error("Invalid refresh token.");
  }

  const session = await RefreshSession.findOne({
    _id: decoded.jti,
    userId: decoded.userId,
    revokedAt: null,
    expiresAt: { $gt: new Date() },
  }).select("+tokenHash");

  if (
    !session ||
    session.tokenHash !== hashToken(refreshToken)
  ) {
    throw new Error("Invalid or revoked refresh session.");
  }

  const user = await User.findById(decoded.userId);

  if (!user || !user.isActive) {
    throw new Error("User account is unavailable.");
  }

  const newAccessToken = generateAccessToken({
    userId: user._id.toString(),
    role: user.role,
  });

  const newRefreshToken = generateRefreshToken(
    user._id.toString(),
    session._id.toString()
  );

  // Atomically replace the old token hash.
  const result = await RefreshSession.updateOne(
    {
      _id: session._id,
      tokenHash: hashToken(refreshToken),
      revokedAt: null,
      expiresAt: { $gt: new Date() },
    },
    {
      $set: {
        tokenHash: hashToken(newRefreshToken),
        expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      },
    }
  );

  if (result.modifiedCount !== 1) {
    throw new Error("Refresh token has already been used.");
  }

  return {
    accessToken: newAccessToken,
    refreshToken: newRefreshToken,
  };
};

export const logoutUser = async (
  refreshToken: string
): Promise<void> => {
  const decoded = verifyRefreshToken(refreshToken);

  if (
    typeof decoded === "string" ||
    !decoded.sub ||
    !decoded.jti ||
    typeof decoded.userId !== "string"
  ) {
    throw new Error("Invalid refresh token.");
  }

  await RefreshSession.updateOne(
    {
      _id: decoded.jti,
      userId: decoded.userId,
      tokenHash: hashToken(refreshToken),
      revokedAt: null,
    },
    {
      $set: {
        revokedAt: new Date(),
      },
    }
  );
};
