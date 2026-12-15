import { z } from "zod";

/**
 * Comments and the editable forwarding paragraph are required when forwarding
 * a case to the next review level.
 */
export const forwardCaseSchema = z.object({
  comments: z
    .string()
    .trim()
    .min(1, "Forwarding comments are required.")
    .max(3000, "Comments cannot exceed 3000 characters."),
  forwardingText: z
    .string()
    .trim()
    .min(1, "Forwarding paragraph is required.")
    .max(3000, "Forwarding paragraph cannot exceed 3000 characters."),
}).strict();

export type ForwardCaseInput = z.infer<typeof forwardCaseSchema>;

/**
 * Comments required when returning a case
 * for correction.
 */
export const workflowReturnCaseSchema = z.object({
  comments: z
    .string()
    .trim()
    .min(1, "Correction comments are required.")
    .max(3000, "Comments cannot exceed 3000 characters."),
}).strict();

export type WorkflowReturnCaseInput = z.infer<
  typeof workflowReturnCaseSchema
>;

/**
 * Reopening a completed case requires a reason.
 */
export const reopenCaseSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(10, "Reopening reason must contain at least 10 characters.")
    .max(3000, "Reason cannot exceed 3000 characters."),
}).strict();

export type ReopenCaseInput = z.infer<typeof reopenCaseSchema>;

/**
 * Completing administrative review.
 */
export const completeAdministrativeReviewSchema = z.object({
  comments: z
    .string()
    .trim()
    .max(3000, "Comments cannot exceed 3000 characters.")
    .default("Administrative review completed."),
}).strict();

export type CompleteAdministrativeReviewInput = z.infer<
  typeof completeAdministrativeReviewSchema
>;

/**
 * Forwarding a case for official approval.
 */
export const forwardForOfficialApprovalSchema = z.object({
  comments: z
    .string()
    .trim()
    .min(1, "Forwarding comments are required.")
    .max(3000, "Comments cannot exceed 3000 characters."),

  destination: z
    .string()
    .trim()
    .min(1, "Forwarding destination is required.")
    .max(200, "Destination cannot exceed 200 characters."),
}).strict();

export type ForwardForOfficialApprovalInput = z.infer<
  typeof forwardForOfficialApprovalSchema
>;
