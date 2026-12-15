import type { Types } from "mongoose";

export const USER_ROLES = {
  SUPER_ADMIN: "super_admin",
  ADMIN: "admin",
  MODERATOR: "moderator",
  DATA_ENTRY: "data_entry",
} as const;

export type UserRole = (typeof USER_ROLES)[keyof typeof USER_ROLES];

export interface IUserSignatureProfile {
  imageUrl: string;
  storagePath: string;
  deleteUrl: string;
  designation: string;
}

export interface IUser {
  name: string;
  email: string;
  passwordHash: string;
  role: UserRole;

  parentId: Types.ObjectId | null;
  adminId: Types.ObjectId | null;
  moderatorId: Types.ObjectId | null;

  // Official signature profile
  signatureProfile: IUserSignatureProfile | null;

  isActive: boolean;
}
