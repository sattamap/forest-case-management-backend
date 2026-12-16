import type { Request, Response } from "express";

import {
  loginUser,
  refreshUserTokens,
  logoutUser,
} from "../services/auth.service.js";

import { authConfig } from "../config/auth.js";

// ========================================
// Cookie Helpers
// ========================================

const cookieOptions = authConfig.cookieOptions;

const setAuthCookies = (
  res: Response,
  accessToken: string,
  refreshToken: string,
): void => {
  res.cookie(authConfig.accessTokenCookieName, accessToken, {
    ...cookieOptions,
    maxAge: authConfig.accessTokenMaxAge,
  });

  res.cookie(authConfig.refreshTokenCookieName, refreshToken, {
    ...cookieOptions,
    maxAge: authConfig.refreshTokenMaxAge,
  });
};

const clearAuthCookies = (res: Response): void => {
  res.clearCookie(authConfig.accessTokenCookieName, cookieOptions);

  res.clearCookie(authConfig.refreshTokenCookieName, cookieOptions);
};

// ========================================
// Login Controller
// ========================================

export const login = async (req: Request, res: Response): Promise<void> => {
  try {
    const { email, password } = req.body;

    if (
      typeof email !== "string" ||
      typeof password !== "string" ||
      !email.trim() ||
      !password
    ) {
      res.status(400).json({
        success: false,
        message: "Email and password are required.",
      });
      return;
    }

    const result = await loginUser(email, password);

    setAuthCookies(res, result.tokens.accessToken, result.tokens.refreshToken);

    res.status(200).json({
      success: true,
      message: "Login successful.",
      data: {
        user: result.user,
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Login failed.";

    const status =
      message === "Invalid email or password." ||
      message === "Your account is inactive."
        ? 401
        : 500;

    res.status(status).json({
      success: false,
      message: status === 401 ? "Invalid email or password." : "Login failed.",
    });
  }
};

// ========================================
// Refresh Token Controller
// ========================================

export const refresh = async (req: Request, res: Response): Promise<void> => {
  try {
    console.info("[FCMS AUTH REFRESH]", {
      cookieHeaderPresent: Boolean(req.headers.cookie),
      parsedCookiesPresent: Boolean(req.cookies),
      refreshCookiePresent: Boolean(
        req.cookies?.[authConfig.refreshTokenCookieName],
      ),
      cookieNames: Object.keys(req.cookies ?? {}),
    });
    const refreshToken = req.cookies?.[authConfig.refreshTokenCookieName];

    if (!refreshToken) {
      res.status(401).json({
        success: false,
        message: "Refresh token is required.",
      });
      return;
    }

    const tokens = await refreshUserTokens(refreshToken);

    setAuthCookies(res, tokens.accessToken, tokens.refreshToken);

    res.status(200).json({
      success: true,
      message: "Tokens refreshed successfully.",
    });
  } catch {
    clearAuthCookies(res);

    res.status(401).json({
      success: false,
      message: "Invalid or expired refresh session.",
    });
  }
};

// ========================================
// Logout Controller
// ========================================

export const logout = async (req: Request, res: Response): Promise<void> => {
  try {
    const refreshToken = req.cookies?.[authConfig.refreshTokenCookieName];

    if (refreshToken) {
      await logoutUser(refreshToken);
    }

    clearAuthCookies(res);

    res.status(200).json({
      success: true,
      message: "Logout successful.",
    });
  } catch {
    clearAuthCookies(res);

    res.status(200).json({
      success: true,
      message: "Logout completed.",
    });
  }
};

// ========================================
// Current Logged-in User Controller
// ========================================
export const getMe = (req: Request, res: Response): void => {
  // No active session is a normal condition on the login page.
  if (!req.user) {
    res.status(200).json({
      success: true,
      data: {
        user: null,
      },
    });
    return;
  }

  res.status(200).json({
    success: true,
    data: {
      user: req.user,
    },
  });
};