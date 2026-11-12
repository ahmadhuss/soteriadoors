import { describe, expect, it } from "vitest";
import { addRevision, releaseForManufacturing, reviewRevision, submitForReview, updateRevisionNote } from "@/lib/drawings/service";
import { nextRevisionCode, sanitizeFileName, validateUpload } from "@/lib/drawings/rules";
import { ADMIN, MemoryDrawingRepo, MemoryStorage, pdfFile, REVIEWER } from "./helpers";

function setup() {
  const repo = new MemoryDrawingRepo();
  const storage = new MemoryStorage();
  return { deps: { repo, storage }, repo, storage };
}
const base = { drawingId: "dr1", projectId: "p1", note: null as string | null };

describe("drawing revisions", () => {
  it("creating a new revision keeps prior files and metadata (no overwrite)", async () => {
    const { deps, repo, storage } = setup();
    const a = await addRevision(deps, { ...base, file: pdfFile("a.pdf"), note: "first", actor: REVIEWER });
    await submitForReview(deps, a.id, REVIEWER);
    await reviewRevision(deps, a.id, "APPROVED", REVIEWER);

    const b = await addRevision(deps, { ...base, file: pdfFile("b.pdf", 5), note: "second", actor: REVIEWER });

    expect([a.revisionCode, b.revisionCode]).toEqual(["A", "B"]);
    expect(a.fileLocation).not.toBe(b.fileLocation);
    expect(storage.files.size).toBe(2);
    const first = repo.revisions.find((r) => r.revisionCode === "A")!;
    expect(first).toMatchObject({ status: "APPROVED", note: "first", originalFileName: "a.pdf" });
    expect((await storage.get(first.fileLocation)).byteLength).toBe(12);
  });

  it("approved revisions are immutable", async () => {
    const { deps } = setup();
    const a = await addRevision(deps, { ...base, file: pdfFile(), actor: REVIEWER });
    await submitForReview(deps, a.id, REVIEWER);
    await reviewRevision(deps, a.id, "APPROVED", REVIEWER);
    await expect(updateRevisionNote(deps, a.id, "edit", REVIEWER)).rejects.toThrow(/cannot be modified/);
    await expect(reviewRevision(deps, a.id, "REJECTED", REVIEWER)).rejects.toThrow(/immutable/);
    await expect(submitForReview(deps, a.id, REVIEWER)).rejects.toThrow(/immutable/);
  });

  it("an unapproved drawing cannot be released to manufacturing", async () => {
    const { deps, repo } = setup();
    const a = await addRevision(deps, { ...base, file: pdfFile(), actor: REVIEWER });
    await expect(releaseForManufacturing(deps, a.id, REVIEWER)).rejects.toThrow(/explicitly approved/);
    await submitForReview(deps, a.id, REVIEWER);
    await expect(releaseForManufacturing(deps, a.id, REVIEWER)).rejects.toThrow(/explicitly approved/);
    await reviewRevision(deps, a.id, "REJECTED", REVIEWER);
    await expect(releaseForManufacturing(deps, a.id, REVIEWER)).rejects.toThrow(/explicitly approved/);
    expect(repo.revisions[0].releasedAt).toBeNull();
  });

  it("an approved revision can be released exactly once, by a reviewer", async () => {
    const { deps, repo } = setup();
    const a = await addRevision(deps, { ...base, file: pdfFile(), actor: ADMIN });
    await submitForReview(deps, a.id, ADMIN);
    await expect(reviewRevision(deps, a.id, "APPROVED", ADMIN)).rejects.toThrow(/Only a Reviewer/);
    await reviewRevision(deps, a.id, "APPROVED", REVIEWER);
    await expect(releaseForManufacturing(deps, a.id, ADMIN)).rejects.toThrow(/Only a Reviewer/);
    await releaseForManufacturing(deps, a.id, REVIEWER);
    expect(repo.revisions[0].releasedAt).toBeInstanceOf(Date);
    await expect(releaseForManufacturing(deps, a.id, REVIEWER)).rejects.toThrow(/already been released/);
  });
});

describe("upload safety", () => {
  const head = (b: number[]) => new Uint8Array(b);
  it("allows PDF/PNG/JPEG with matching magic bytes", () => {
    expect(validateUpload({ fileName: "x.pdf", mimeType: "application/pdf", size: 10, head: head([0x25, 0x50, 0x44, 0x46, 0x2d]) }).extension).toBe("pdf");
    expect(validateUpload({ fileName: "x.png", mimeType: "image/png", size: 10, head: head([0x89, 0x50, 0x4e, 0x47]) }).mimeType).toBe("image/png");
  });
  it("rejects executables, mismatches, oversize and bad content", () => {
    const pdfHead = head([0x25, 0x50, 0x44, 0x46, 0x2d]);
    expect(() => validateUpload({ fileName: "evil.exe", mimeType: "application/pdf", size: 10, head: pdfHead })).toThrow();
    expect(() => validateUpload({ fileName: "evil.exe.pdf", mimeType: "application/pdf", size: 10, head: pdfHead })).toThrow(/Executable/);
    expect(() => validateUpload({ fileName: "x.pdf", mimeType: "image/png", size: 10, head: pdfHead })).toThrow(/does not match/);
    expect(() => validateUpload({ fileName: "x.pdf", mimeType: "application/pdf", size: 6 * 1024 * 1024, head: pdfHead })).toThrow(/too large/);
    expect(() => validateUpload({ fileName: "x.pdf", mimeType: "application/pdf", size: 10, head: head([1, 2, 3]) })).toThrow(/valid/);
  });
  it("sanitises file names and generates revision codes", () => {
    expect(sanitizeFileName("..\\..\\etc/pass wd?.pdf")).toBe("pass wd_.pdf");
    expect(nextRevisionCode([])).toBe("A");
    expect(nextRevisionCode(["A", "B"])).toBe("C");
    expect(nextRevisionCode(["Z"])).toBe("AA");
  });
});
