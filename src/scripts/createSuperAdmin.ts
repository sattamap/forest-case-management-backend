
import "dotenv/config";

import mongoose from "mongoose";
import bcrypt from "bcryptjs";

import connectDB from "../config/db.js";
import User from "../models/User.model.js";
import { USER_ROLES } from "../types/user.types.js";

const createSuperAdmin = async (): Promise<void> => {
  try {
    const name = process.env.BOOTSTRAP_SUPER_ADMIN_NAME;
    const email = process.env.BOOTSTRAP_SUPER_ADMIN_EMAIL;
    const password = process.env.BOOTSTRAP_SUPER_ADMIN_PASSWORD;

    // Validate environment variables
    if (!name || !email || !password) {
      throw new Error(
        "Super Admin name, email and password are required."
      );
    }

    if (password.length < 12) {
      throw new Error(
        "Super Admin password must contain at least 12 characters."
      );
    }

    await connectDB();

    // Prevent creating multiple initial Super Admin accounts
    const existingSuperAdmin = await User.findOne({
      role: USER_ROLES.SUPER_ADMIN,
    });

    if (existingSuperAdmin) {
      throw new Error(
        "A Super Admin already exists. Bootstrap cancelled."
      );
    }

    const normalizedEmail = email.trim().toLowerCase();

    // Check whether the email is already registered
    const existingUser = await User.findOne({
      email: normalizedEmail,
    });

    if (existingUser) {
      throw new Error("This email is already registered.");
    }

    // Hash the password
    const passwordHash = await bcrypt.hash(password, 12);

    // Create initial Super Admin
    const superAdmin = await User.create({
      name: name.trim(),
      email: normalizedEmail,
      passwordHash,
      role: USER_ROLES.SUPER_ADMIN,
      parentId: null,
      adminId: null,
      moderatorId: null,
      isActive: true,
    });

    console.log("Super Admin created successfully!");
    console.log("User ID:", superAdmin._id);
    console.log("Email:", superAdmin.email);
  } catch (error) {
    console.error("Super Admin creation failed:", error);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
};

createSuperAdmin();
