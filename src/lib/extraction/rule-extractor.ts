import type { ExtractedDoor, ExtractedDraft, ExtractedHardware } from "./schema";

/**
 * Deterministic, regex-based extraction. No network, no AI model, no charges.
 * It only recognises simple phrasing like the fixture text and always flags
 * anything it could not find. Output is a DRAFT that requires human review.
 */

export const RULE_BASED_LABEL = "Rule-based extraction — no AI model used";

const DOOR_REF = /\bD-?\d{2,4}[A-Z]?\b/gi;

type HardwareKey = "HINGE" | "LOCKSET" | "HANDLE" | "CLOSER" | "SEAL";

const HARDWARE_PATTERNS: { category: HardwareKey; label: string; pattern: RegExp }[] = [
  { category: "HINGE", label: "Hinges", pattern: /\bhinges?\b/i },
  { category: "LOCKSET", label: "Lockset", pattern: /\block\s?sets?\b|\blocks?\b|\blatch(?:es|set)?\b/i },
  { category: "HANDLE", label: "Handle set", pattern: /\bhandle(?:\s?sets?)?\b|\blever\b|\bpull\b/i },
  { category: "CLOSER", label: "Door closer", pattern: /\bclosers?\b/i },
  { category: "SEAL", label: "Seals", pattern: /\bseals?\b|\bgaskets?\b|\bintumescent\b/i },
];

/** Core hardware a door schedule is expected to address; seals are only flagged if mentioned. */
const CORE_HARDWARE: HardwareKey[] = ["HINGE", "LOCKSET", "HANDLE", "CLOSER"];

const UNCONFIRMED =
  /\b(?:to be confirmed|tbc|tbd|to be determined|not specified|unspecified|not stated|unclear|undecided|selections?|to be selected|to be advised)\b/i;

function normalise(text: string): string {
  return text.replace(/\r\n?/g, "\n").replace(/[ \t]+/g, " ").replace(/×/g, "x");
}

function splitSentences(segment: string): string[] {
  return segment
    .split(/(?<=[.;])\s+|\n+/)
    .map((s) => s.trim())
    .filter(Boolean);
}

function parseQuantity(segment: string): number | null {
  const m =
    segment.match(/\b(\d{1,4})\s*(?:units?|nos?\.?|off|doors?|sets?|pcs|pieces)\b/i) ??
    segment.match(/\bqty\.?\s*:?\s*(\d{1,4})\b/i) ??
    segment.match(/\bquantity\s*:?\s*(\d{1,4})\b/i);
  return m ? Number(m[1]) : null;
}

function parseDimensions(segment: string): { heightMm: number | null; widthMm: number | null } {
  // Labelled: "2100mm high x 900mm wide", "900 wide x 2100 high"
  const m = segment.match(
    /(\d{3,4})\s*(?:mm)?\s*(?:(high|h|wide|w)\b)?\s*x\s*(\d{3,4})\s*(?:mm)?\s*(?:(high|h|wide|w)\b)?/i,
  );
  if (!m) return { heightMm: null, widthMm: null };

  const a = Number(m[1]);
  const b = Number(m[3]);
  const la = m[2]?.toLowerCase();
  const lb = m[4]?.toLowerCase();

  if (la === "wide" || la === "w" || lb === "high" || lb === "h") return { heightMm: b, widthMm: a };
  if (la === "high" || la === "h" || lb === "wide" || lb === "w") return { heightMm: a, widthMm: b };
  // Unlabelled: convention is height x width; swap only if that is clearly implausible.
  return a >= b ? { heightMm: a, widthMm: b } : { heightMm: b, widthMm: a };
}

function parseFireRating(segment: string): { text: string | null; smoke: boolean } {
  const smoke = /\bsmoke\b/i.test(segment);
  const minutes = segment.match(/\b(\d{2,3})\s*[- ]?\s*(?:min(?:ute)?s?)\b/i);
  const frl = segment.match(/\bFRL\s*[:\-]?\s*(\d{2,3}\s*\/\s*\d{2,3}\s*\/\s*\d{2,3}|-\/\d{2,3}\/-)/i);
  if (frl) return { text: `FRL ${frl[1].replace(/\s+/g, "")}`, smoke };
  if (minutes && /fire|resist|rating|rated|requirement|frl/i.test(segment)) {
    return { text: `${minutes[1]} minutes`, smoke };
  }
  if (minutes) return { text: `${minutes[1]} minutes`, smoke };
  return { text: null, smoke };
}

function parseFrameMaterial(segment: string): string | null {
  const m =
    segment.match(/\b((?:solid[- ]core\s+)?(?:timber|steel|hollow[- ]metal|aluminium|aluminum|glazed|veneer|mdf|laminate)[\w\s-]{0,40}?(?:door|frame|leaf|core)s?)\b/i) ??
    segment.match(/\bframe\s*[:\-]?\s*([A-Za-z][\w\s-]{2,40}?)(?:[.,;]|$)/i);
  return m ? m[1].trim() : null;
}

/** The specification explicitly says the item is not needed, e.g. "Closer not required". */
const NOT_REQUIRED = /\b(?:not|no)\s+(?:be\s+)?(?:required|needed|necessary)\b|\bexcluded\b|\bnot applicable\b/i;

function extractHardware(sentences: string[]): { hardware: ExtractedHardware[]; notes: string[]; excluded: Set<HardwareKey> } {
  const found = new Map<HardwareKey, ExtractedHardware>();
  const notes: string[] = [];
  const excluded = new Set<HardwareKey>();

  for (const sentence of sentences) {
    const hits = HARDWARE_PATTERNS.filter((h) => h.pattern.test(sentence));
    if (hits.length === 0) continue;
    // Split mixed sentences ("Lever handle set required. Closer not required." arrive as separate sentences).
    if (NOT_REQUIRED.test(sentence)) {
      for (const h of hits) excluded.add(h.category);
      notes.push(sentence.replace(/\.$/, ""));
      continue;
    }
    notes.push(sentence.replace(/\.$/, ""));
    const unconfirmed = UNCONFIRMED.test(sentence);
    const qtyMatch = sentence.match(/\b(\d{1,2})\s*(?:x\s*)?(?:hinges?|locks?|closers?|handles?|seals?)\b/i);
    for (const h of hits) {
      const prev = found.get(h.category);
      // An unconfirmed mention always wins over a bare "required" so ambiguity is never hidden.
      if (prev && prev.status === "unconfirmed") continue;
      found.set(h.category, {
        category: h.category,
        description: h.label,
        quantityPerDoor: qtyMatch && h.category === "HINGE" ? Number(qtyMatch[1]) : null,
        status: unconfirmed ? "unconfirmed" : "required",
      });
    }
  }
  return { hardware: [...found.values()], notes, excluded };
}

function buildDoor(reference: string, segment: string): { door: ExtractedDoor; ambiguities: string[] } {
  const sentences = splitSentences(segment);
  const quantity = parseQuantity(segment);
  const { heightMm, widthMm } = parseDimensions(segment);
  const rating = parseFireRating(segment);
  const frameMaterial = parseFrameMaterial(segment);
  const { hardware, notes, excluded } = extractHardware(sentences);

  const category: ExtractedDoor["category"] = rating.smoke ? "SMOKE_RATED" : rating.text ? "FIRE_RATED" : "STANDARD";

  const missing: string[] = [];
  const ambiguities: string[] = [];

  if (quantity === null) missing.push("Quantity not stated");
  if (heightMm === null || widthMm === null) missing.push("Height/width (mm) not stated");
  if (!frameMaterial) missing.push("Frame/material not stated");

  const byCategory = new Map(hardware.map((h) => [h.category, h]));
  for (const key of CORE_HARDWARE) {
    if (excluded.has(key)) continue; // explicitly not required: nothing to flag
    const label = HARDWARE_PATTERNS.find((h) => h.category === key)!.label.toLowerCase();
    const entry = byCategory.get(key);
    if (!entry) {
      missing.push(`${label[0].toUpperCase()}${label.slice(1)} not mentioned`);
    } else if (entry.status === "unconfirmed") {
      missing.push(`${label[0].toUpperCase()}${label.slice(1)} selection to be confirmed`);
    } else if (key === "HINGE" && entry.quantityPerDoor === null) {
      missing.push("Hinge quantity per door not stated");
    }
  }

  if (category === "FIRE_RATED" && rating.text) {
    ambiguities.push(
      `${reference}: rating text "${rating.text}" was copied from the specification — it is not verified or certified.`,
    );
  }

  return {
    door: {
      reference: reference.toUpperCase().replace(/^D(?=\d)/, "D-"),
      category,
      quantity,
      heightMm,
      widthMm,
      fireRating: rating.text,
      frameMaterial,
      hardwareNotes: notes.join(" ").slice(0, 500),
      hardware,
      missingFields: missing,
    },
    ambiguities,
  };
}

export function ruleBasedExtract(sourceText: string): ExtractedDraft {
  const text = normalise(sourceText);
  const matches = [...text.matchAll(DOOR_REF)];

  if (matches.length === 0) {
    return {
      doors: [],
      ambiguities: [
        "No door references (e.g. D-101) were found. The rule-based extractor only recognises simple phrasing — add doors manually on the Door Schedule page.",
      ],
    };
  }

  // Segment the text so each door gets the text from its reference to the next door reference.
  const doors = new Map<string, ExtractedDoor>();
  const ambiguities: string[] = [];

  matches.forEach((match, i) => {
    const start = match.index ?? 0;
    const end = i + 1 < matches.length ? (matches[i + 1].index ?? text.length) : text.length;
    const segment = text.slice(start, end).trim();
    const ref = match[0];
    const { door, ambiguities: a } = buildDoor(ref, segment);
    const existing = doors.get(door.reference);
    if (existing) {
      ambiguities.push(`${door.reference} is mentioned more than once — only the first mention was used; please check.`);
      return;
    }
    doors.set(door.reference, door);
    ambiguities.push(...a);
  });

  for (const d of doors.values()) {
    if (d.missingFields.length > 0) {
      ambiguities.push(`${d.reference}: ${d.missingFields.length} missing or unclear field(s) — see flagged items.`);
    }
  }

  return { doors: [...doors.values()], ambiguities };
}
