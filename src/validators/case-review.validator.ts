import { z } from "zod";

export const returnCaseSchema = z.object({
  comments: z.string()
    .trim()
    .min(1, "Correction comments are required.")
    .max(3000, "Comments cannot exceed 3000 characters."),
}).strict();

export type ReturnCaseInput = z.infer<
  typeof returnCaseSchema
>;