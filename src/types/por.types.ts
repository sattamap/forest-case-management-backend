/**
 * Bangladesh Form No. 1646
 * Prosecution Offence Report (POR)
 *
 * TypeScript data structure based on the official blank form.
 */

export interface PORNumber {
  part1: string;
  part2: string;
  part3: string;
}

export interface POROfficeInformation {
  division: string;
  porNumber: PORNumber;
  porDate: string; // YYYY-MM-DD
  revenueStation: string;
  range: string;
}

export interface POROffenceInformation {
  offenceType: string;
  discoveryDateTime: string;
  offenceLocation: string;
  discoveredBy: string;
}

export interface PORAccused {
  name: string;
  fatherName: string;
  village: string;
  policeStation: string;
  district: string;
}

export interface PORRichTextMark {
  type: string;
  attrs?: Record<string, unknown>;
}

export interface PORRichTextNode {
  type: string;
  attrs?: Record<string, unknown>;
  content?: PORRichTextNode[];
  marks?: PORRichTextMark[];
  text?: string;
}

export interface PORRichTextDocument {
  type: "doc";
  content: PORRichTextNode[];
}

export interface PORDetailedReport {
  narrative?: string; // Legacy plain-text report
  content?: PORRichTextDocument; // New Tiptap rich-text report
}

export interface PORApproval {
  approvedBy: string;
  designation: string;
  approvalMethod: "digital" | "manual";
  approvedAt?: string;
  signatureFileUrl?: string;
}

/**
 * First forwarding:
 * Revenue Station / Range to Forest Conservator
 */
export interface PORForwardingToForestConservator {
  memoNumber: string;
  memoDate: string;
  forwardingText?: string;
  approval?: PORApproval;
}

/**
 * Second forwarding:
 * Forest Conservator / Acting Officer to Magistrate
 */
export interface PORForwardingToMagistrate {
  memoNumber: string;
  memoDate: string;
  forwardingText?: string;
  approval?: PORApproval;
}

export interface PORForwardingInformation {
  toForestConservator: PORForwardingToForestConservator;
  toMagistrate: PORForwardingToMagistrate;
}

export interface PORFormData {
  formNumber: "1646";

  officeInformation: POROfficeInformation;

  offenceInformation: POROffenceInformation;

  // Completed by the Divisional Forest Officer.
  applicableLawsAndSections: string;

  accusedPersons: PORAccused[];

  witnesses: string[];

  detailedReport: PORDetailedReport;

  accusedStatement: string;

  forwardingInformation?: PORForwardingInformation;
}
