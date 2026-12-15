import { z } from "zod";

// --------------------------------------------------
// Common validation helpers
// --------------------------------------------------

const NOT_APPLICABLE = "প্রযোজ্য নয়";

const requiredText = z.string().trim().min(1, "This field is required.");

const requiredTextOrNA = z
  .string()
  .trim()
  .min(1, "Enter information or explicitly mark it as not applicable.");

const optionalText = z.string().trim().optional();

const dateSchema = z.iso.date("Enter a valid date (YYYY-MM-DD).");

const dateTimeSchema = z.iso.datetime("Enter a valid date and time.");

// --------------------------------------------------
// Tiptap rich-text validation
// --------------------------------------------------

type PORRichTextMarkInput = {
  type: string;
  attrs?: Record<string, unknown>;
};

type PORRichTextNodeInput = {
  type: string;
  attrs?: Record<string, unknown>;
  content?: PORRichTextNodeInput[];
  marks?: PORRichTextMarkInput[];
  text?: string;
};

const richTextMarkSchema = z
  .object({
    type: requiredText,
    attrs: z.record(z.string(), z.unknown()).optional(),
  })
  .strict();

const richTextNodeSchema: z.ZodType<PORRichTextNodeInput> = z.lazy(() =>
  z
    .object({
      type: requiredText,
      attrs: z.record(z.string(), z.unknown()).optional(),
      content: z.array(richTextNodeSchema).optional(),
      marks: z.array(richTextMarkSchema).optional(),
      text: z.string().optional(),
    })
    .strict(),
);

const richTextDocumentSchema = z
  .object({
    type: z.literal("doc"),
    content: z.array(richTextNodeSchema),
  })
  .strict();

function extractRichText(node: PORRichTextNodeInput): string {
  const ownText = node.text ?? "";
  const childText = node.content?.map(extractRichText).join(" ") ?? "";

  return `${ownText} ${childText}`;
}

function hasReportText(report: {
  narrative?: string;
  content?: {
    content: PORRichTextNodeInput[];
  };
}): boolean {
  const legacyText = report.narrative?.trim() ?? "";

  const richText =
    report.content?.content
      .map(extractRichText)
      .join(" ")
      .replace(/\s+/g, " ")
      .trim() ?? "";

  return Boolean(legacyText || richText);
}

// Accepts either legacy narrative or new Tiptap content.
// At least one must contain actual text.
const detailedReportSubmissionSchema = z
  .object({
    narrative: optionalText,
    content: richTextDocumentSchema.optional(),
  })
  .strict()
  .superRefine((report, ctx) => {
    if (!hasReportText(report)) {
      ctx.addIssue({
        code: "custom",
        message: "Detailed report is required.",
      });
    }
  });

// --------------------------------------------------
// Approval information
// --------------------------------------------------

const approvalSchema = z
  .object({
    approvedBy: requiredText,
    designation: requiredText,
    approvalMethod: z.enum(["digital", "manual"]),
    approvedAt: z.iso.datetime().optional(),
    signatureFileUrl: optionalText,
  })
  .strict();

// --------------------------------------------------
// POR number
// --------------------------------------------------

const porNumberSchema = z
  .object({
    part1: requiredText,
    part2: requiredText,
    part3: requiredText,
  })
  .strict();

// --------------------------------------------------
// Office information
// --------------------------------------------------

const officeInformationSchema = z
  .object({
    division: requiredText,
    porNumber: porNumberSchema,
    porDate: dateSchema,
    revenueStation: requiredText,
    range: requiredText,
  })
  .strict();

// --------------------------------------------------
// Offence information
// --------------------------------------------------

const offenceInformationSchema = z
  .object({
    offenceType: requiredText,
    discoveryDateTime: dateTimeSchema,
    offenceLocation: requiredText,
    discoveredBy: requiredText,
  })
  .strict();

// --------------------------------------------------
// Accused person
// --------------------------------------------------

const accusedSchema = z
  .object({
    name: requiredText,
    fatherName: requiredTextOrNA,
    village: requiredTextOrNA,
    policeStation: requiredTextOrNA,
    district: requiredTextOrNA,
  })
  .strict();

// Partial accused records are allowed in drafts.
const accusedDraftSchema = z
  .object({
    name: z.string().trim().optional(),
    fatherName: z.string().trim().optional(),
    village: z.string().trim().optional(),
    policeStation: z.string().trim().optional(),
    district: z.string().trim().optional(),
  })
  .strict();

// --------------------------------------------------
// Forwarding information
// --------------------------------------------------

const forwardingToForestConservatorSchema = z
  .object({
    memoNumber: requiredText,
    memoDate: dateSchema,
    forwardingText: optionalText,
    approval: approvalSchema.optional(),
  })
  .strict();

const forwardingToMagistrateSchema = z
  .object({
    memoNumber: requiredText,
    memoDate: dateSchema,
    forwardingText: optionalText,
    approval: approvalSchema.optional(),
  })
  .strict();

// --------------------------------------------------
// Complete POR form schema
// --------------------------------------------------

export const porFormSchema = z
  .object({
    formNumber: z.literal("1646"),

    officeInformation: officeInformationSchema,

    offenceInformation: offenceInformationSchema,

    applicableLawsAndSections: requiredText,

    accusedPersons: z
      .array(accusedSchema)
      .min(1, "At least one accused person is required."),

    // Witnesses are optional.
    witnesses: z.array(requiredText).default([]),

    // Supports both legacy narrative and Tiptap content.
    detailedReport: detailedReportSubmissionSchema,

    // The accused statement may be completed later.
    accusedStatement: optionalText,

    // Forwarding is completed at later official stages.
    // Forwarding is completed at later official stages.
    forwardingInformation: z
      .object({
        toForestConservator: forwardingToForestConservatorSchema.optional(),

        toMagistrate: forwardingToMagistrateSchema.optional(),
      })
      .strict()
      .optional(),
  })
  .strict();

export type PORFormInput = z.infer<typeof porFormSchema>;

// --------------------------------------------------
// POR submission validation
// --------------------------------------------------

/**
 * Submission rules:
 *
 * - Office information is required.
 * - Offence information is required.
 * - At least one complete accused person is required.
 * - Witnesses are optional.
 * - Detailed report must contain actual text.
 * - Applicable laws and sections are completed by the DFO.
 * - Accused statement may be completed later.
 * - Forwarding information is completed at later official stages.
 */

export const porSubmissionSchema = porFormSchema.extend({
  applicableLawsAndSections: optionalText,

  // Forwarding information is completed at later
  // administrative stages, not by Data Entry.
  forwardingInformation: z
    .object({
      toForestConservator: forwardingToForestConservatorSchema
        .partial()
        .optional(),

      toMagistrate: forwardingToMagistrateSchema.partial().optional(),
    })
    .strict()
    .optional(),
});

export type PORSubmissionInput = z.infer<typeof porSubmissionSchema>;

// --------------------------------------------------
// POR draft validation
// --------------------------------------------------

export const porDraftSchema = z
  .object({
    formNumber: z.literal("1646").optional(),

    officeInformation: officeInformationSchema.partial().optional(),

    offenceInformation: offenceInformationSchema.partial().optional(),

    applicableLawsAndSections: optionalText,

    // Partial accused records are allowed in drafts.
    accusedPersons: z.array(accusedDraftSchema).optional(),

    // Empty witness list is allowed.
    witnesses: z.array(z.string().trim()).optional(),

    // Drafts can contain either or both report formats.
    // Neither is mandatory until submission.
    detailedReport: z
      .object({
        narrative: z.string().trim().optional(),
        content: richTextDocumentSchema.optional(),
      })
      .strict()
      .optional(),

    accusedStatement: optionalText,

    forwardingInformation: z
      .object({
        toForestConservator: forwardingToForestConservatorSchema
          .partial()
          .optional(),

        toMagistrate: forwardingToMagistrateSchema.partial().optional(),
      })
      .strict()
      .optional(),
  })
  .strict();

export type PORDraftInput = z.infer<typeof porDraftSchema>;

// Export the marker for use by the frontend.
export { NOT_APPLICABLE };
