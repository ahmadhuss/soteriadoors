import { DomainError } from "../errors";

export type RevisionStatusValue = "DRAFT" | "UNDER_REVIEW" | "APPROVED" | "REJECTED";

export const MAX_DRAWING_BYTES = 5 * 1024 * 1024; // 5 MB upload limit

export const ALLOWED_TYPES: Record<string, { mime: string; magic: number[] }> = {
  pdf: { mime: "application/pdf", magic: [0x25, 0x50, 0x44, 0x46, 0x2d] }, // %PDF-
  png: { mime: "image/png", magic: [0x89, 0x50, 0x4e, 0x47] },
  jpg: { mime: "image/jpeg", magic: [0xff, 0xd8, 0xff] },
  jpeg: { mime: "image/jpeg", magic: [0xff, 0xd8, 0xff] },
};

const EXECUTABLE_EXT = /\.(exe|bat|cmd|com|sh|js|mjs|msi|scr|ps1|php|dll|jar|vbs|app|apk)(\.|$)/i;

export interface UploadCheckInput {
  fileName: string;
  mimeType: string;
  size: number;
  head: Uint8Array;
}

export interface ValidatedUpload {
  safeName: string;
  extension: string;
  mimeType: string;
}

/** Strips any path, control characters and unusual characters from a client-supplied filename. */
export function sanitizeFileName(name: string): string {
  const base = name.split(/[\\/]/).pop() ?? "";
  const cleaned = base
    .replace(/[\u0000-\u001f\u007f]/g, "")
    .replace(/[^A-Za-z0-9._ ()-]/g, "_")
    .replace(/\.{2,}/g, ".")
    .replace(/^\.+/, "")
    .trim();
  return cleaned.slice(0, 120) || "drawing";
}

export function validateUpload(input: UploadCheckInput): ValidatedUpload {
  if (input.size <= 0) throw new DomainError("The selected file is empty.", "invalid_upload");
  if (input.size > MAX_DRAWING_BYTES) {
    throw new DomainError(`File is too large (max ${MAX_DRAWING_BYTES / 1024 / 1024} MB).`, "invalid_upload");
  }
  const safeName = sanitizeFileName(input.fileName);
  if (EXECUTABLE_EXT.test(safeName)) throw new DomainError("Executable files are not allowed.", "invalid_upload");

  const extension = (safeName.split(".").pop() ?? "").toLowerCase();
  const allowed = ALLOWED_TYPES[extension];
  if (!allowed) throw new DomainError("Only PDF, PNG and JPEG drawings are allowed.", "invalid_upload");
  if (input.mimeType !== allowed.mime) {
    throw new DomainError("The file type does not match its extension.", "invalid_upload");
  }
  const headOk = allowed.magic.every((byte, i) => input.head[i] === byte);
  if (!headOk) throw new DomainError("The file content does not look like a valid PDF/PNG/JPEG.", "invalid_upload");

  return { safeName, extension, mimeType: allowed.mime };
}

/** A, B, … Z, AA, AB, … */
export function nextRevisionCode(existing: string[]): string {
  const toNumber = (code: string) => [...code].reduce((n, ch) => n * 26 + (ch.charCodeAt(0) - 64), 0);
  const toCode = (n: number) => {
    let s = "";
    while (n > 0) {
      const r = (n - 1) % 26;
      s = String.fromCharCode(65 + r) + s;
      n = Math.floor((n - 1) / 26);
    }
    return s;
  };
  const max = existing.filter((c) => /^[A-Z]+$/.test(c)).reduce((m, c) => Math.max(m, toNumber(c)), 0);
  return toCode(max + 1);
}

const TRANSITIONS: Record<RevisionStatusValue, RevisionStatusValue[]> = {
  DRAFT: ["UNDER_REVIEW"],
  UNDER_REVIEW: ["APPROVED", "REJECTED", "DRAFT"],
  APPROVED: [], // immutable: supersede by uploading a new revision
  REJECTED: [], // immutable: supersede by uploading a new revision
};

export function allowedNextStatuses(from: RevisionStatusValue): RevisionStatusValue[] {
  return TRANSITIONS[from];
}

export function assertTransition(from: RevisionStatusValue, to: RevisionStatusValue): void {
  if (!TRANSITIONS[from].includes(to)) {
    throw new DomainError(
      from === "APPROVED"
        ? "An approved revision is immutable. Upload a new revision instead."
        : `A revision cannot move from ${from} to ${to}.`,
      "invalid_transition",
    );
  }
}

export function canRelease(rev: { status: RevisionStatusValue; releasedAt: Date | null }): boolean {
  return rev.status === "APPROVED" && rev.releasedAt === null;
}

export function assertReleasable(rev: { status: RevisionStatusValue; releasedAt: Date | null }): void {
  if (rev.status !== "APPROVED") {
    throw new DomainError("Only an explicitly approved revision can be released for manufacturing.", "not_approved");
  }
  if (rev.releasedAt) throw new DomainError("This revision has already been released for manufacturing.", "already_released");
}

export function assertEditable(rev: { status: RevisionStatusValue; releasedAt: Date | null }): void {
  if (rev.status === "APPROVED" || rev.status === "REJECTED" || rev.releasedAt) {
    throw new DomainError("Approved, rejected or released revisions cannot be modified. Upload a new revision instead.", "immutable");
  }
}
