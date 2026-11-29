import { z } from "zod";

const requiredText = z.string().trim().min(1, "This field is required.");

const optionalText = z.string().trim().optional();

const dateSchema = z.iso.date("Enter a valid date (YYYY-MM-DD).");

const approvalSchema = z
  .object({
    approvedBy: requiredText,
    designation: requiredText,
    approvalMethod: z.enum(["digital", "manual"]),
    approvedAt: z.iso.datetime().optional(),
    signatureFileUrl: optionalText,
  })
  .strict();

const porNumberSchema = z
  .object({
    part1: requiredText,
    part2: requiredText,
    part3: requiredText,
  })
  .strict();

const officeInformationSchema = z
  .object({
    division: requiredText,
    porNumber: porNumberSchema,
    porDate: dateSchema,
    revenueStation: requiredText,
    range: requiredText,
  })
  .strict();

const offenceInformationSchema = z
  .object({
    offenceType: requiredText,
    discoveryDateTime: z.iso.datetime("Enter a valid date and time."),
    offenceLocation: requiredText,
    discoveredBy: requiredText,
  })
  .strict();

const accusedSchema = z
  .object({
    name: requiredText,
    fatherName: requiredText,
    village: requiredText,
    policeStation: requiredText,
    district: requiredText,
  })
  .strict();

const forwardingToForestConservatorSchema = z
  .object({
    memoNumber: requiredText,
    memoDate: dateSchema,
    approval: approvalSchema.optional(),
  })
  .strict();

const forwardingToMagistrateSchema = z
  .object({
    memoNumber: requiredText,
    memoDate: dateSchema,
    magistrateOffice: requiredText,
    approval: approvalSchema.optional(),
  })
  .strict();

export const porFormSchema = z
  .object({
    formNumber: z.literal("1646"),

    officeInformation: officeInformationSchema,

    offenceInformation: offenceInformationSchema,

    applicableLawsAndSections: requiredText,

    accusedPersons: z
      .array(accusedSchema)
      .min(1, "At least one accused person is required."),

    witnesses: z.array(requiredText),

    detailedReport: z
      .object({
        narrative: requiredText,
      })
      .strict(),

    accusedStatement: z.string().trim(),

    forwardingInformation: z
      .object({
        toForestConservator: forwardingToForestConservatorSchema,

        toMagistrate: forwardingToMagistrateSchema,
      })
      .strict()
      .optional(),
  })
  .strict();

export type PORFormInput = z.infer<typeof porFormSchema>;

/**
 * POR submission validation.
 *
 * Legal provisions are completed by the Divisional Forest Officer.
 * Forwarding information is completed at later official stages.
 */
export const porSubmissionSchema = porFormSchema.extend({
  applicableLawsAndSections: z.string().trim().optional(),
});

export type PORSubmissionInput = z.infer<typeof porSubmissionSchema>;

export const porDraftSchema = z
  .object({
    formNumber: z.literal("1646").optional(),

    officeInformation: officeInformationSchema.partial().optional(),

    offenceInformation: offenceInformationSchema.partial().optional(),

    applicableLawsAndSections: z.string().trim().optional(),

    accusedPersons: z.array(accusedSchema).optional(),

    witnesses: z.array(z.string().trim()).optional(),

    detailedReport: z
      .object({
        narrative: z.string().trim().optional(),
      })
      .strict()
      .optional(),

    accusedStatement: z.string().trim().optional(),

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
