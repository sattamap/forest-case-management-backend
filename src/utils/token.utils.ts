import jwt from "jsonwebtoken";
import crypto from "node:crypto";

import type { UserRole } from "../types/user.types.js";

interface TokenPayload {
  userId: string;
  role: UserRole;
}

const getSecret = (name: string): string => {
  const secret = process.env[name];

  if (!secret || Buffer.byteLength(secret) < 32) {
    throw new Error(`${name} must contain at least 32 bytes.`);
  }

  return secret;
};

export const generateAccessToken = (payload: TokenPayload): string => {
  return jwt.sign(payload, getSecret("JWT_ACCESS_SECRET"), {
    expiresIn: "15m",
    issuer: "fcms-api",
    audience: "fcms-client",
  });
};

export const generateRefreshToken = (
  userId: string,
  sessionId: string,
): string => {
  return jwt.sign({ userId }, getSecret("JWT_REFRESH_SECRET"), {
    subject: userId,
    expiresIn: "7d",
    issuer: "fcms-api",
    audience: "fcms-client",
    jwtid: sessionId,
  });
};

export const verifyAccessToken = (token: string) => {
  return jwt.verify(token, getSecret("JWT_ACCESS_SECRET"), {
    issuer: "fcms-api",
    audience: "fcms-client",
  });
};

export const verifyRefreshToken = (token: string) => {
  return jwt.verify(token, getSecret("JWT_REFRESH_SECRET"), {
    issuer: "fcms-api",
    audience: "fcms-client",
  });
};

export const hashToken = (token: string): string => {
  return crypto.createHash("sha256").update(token).digest("hex");
};
