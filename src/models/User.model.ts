import mongoose, { Schema, Document } from "mongoose";
import { USER_ROLES } from "../types/user.types.js";
import type { IUser } from "../types/user.types.js";

export interface IUserDocument extends IUser, Document {}

const signatureProfileSchema = new Schema(
  {
    imageUrl: {
      type: String,
      trim: true,
      default: "",
    },

    storagePath: {
      type: String,
      trim: true,
      default: "",
    },

    deleteUrl: {
      type: String,
      trim: true,
      select: false,
      default: "",
    },

    designation: {
      type: String,
      trim: true,
      maxlength: 150,
      default: "",
    },
  },
  {
    _id: false,
  },
);

const userSchema = new Schema<IUserDocument>(
  {
    name: {
      type: String,
      required: [true, "Name is required"],
      trim: true,
      minlength: 2,
      maxlength: 100,
    },

    email: {
      type: String,
      required: [true, "Email is required"],
      unique: true,
      lowercase: true,
      trim: true,
      maxlength: 254,
    },

    passwordHash: {
      type: String,
      required: [true, "Password hash is required"],
      select: false,
    },

    role: {
      type: String,
      enum: Object.values(USER_ROLES),
      required: true,
    },

    parentId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },

    adminId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },

    moderatorId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      default: null,
    },

    signatureProfile: {
      type: signatureProfileSchema,
      default: null,
    },

    isActive: {
      type: Boolean,
      default: true,
    },
  },
  {
    timestamps: true,
  },
);

// Useful indexes for hierarchical queries
userSchema.index({ parentId: 1 });
userSchema.index({ adminId: 1, role: 1 });
userSchema.index({ moderatorId: 1, role: 1 });

const User = mongoose.model<IUserDocument>("User", userSchema);

export default User;
