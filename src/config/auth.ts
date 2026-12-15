
const isProduction = process.env.NODE_ENV === "production";

export const authConfig = {
  accessTokenCookieName: "fcms_access_token",
  refreshTokenCookieName: "fcms_refresh_token",

  accessTokenExpiresIn: "15m",
  refreshTokenExpiresIn: "7d",

  accessTokenMaxAge: 15 * 60 * 1000,
  refreshTokenMaxAge: 7 * 24 * 60 * 60 * 1000,

  cookieOptions: {
    httpOnly: true,
    secure: isProduction,
    sameSite: (isProduction ? "none" : "strict") as "none" | "strict",
    path: "/",
  },
};
