import { describe, expect, it, vi } from "vitest";
import { ruleBasedExtract, RULE_BASED_LABEL } from "@/lib/extraction/rule-extractor";
import { extractRequirements } from "@/lib/extraction";
import { extractedDraftSchema } from "@/lib/extraction/schema";
import { aiExtract, EXTRACT_TOOL_NAME, ExtractionError, type AiConfig } from "@/lib/extraction/ai-provider";

const FIXTURE =
  "Level 1 corridor: Door D-101, 4 units, 2100mm high x 900mm wide, fire resistance noted as 60 minutes. Hinges required. Lockset and closer selections to be confirmed. Door D-102, 3 units, 2100 x 800mm, 30-minute requirement. Handle set not specified.";

describe("rule-based specification extraction", () => {
  const draft = ruleBasedExtract(FIXTURE);
  const d101 = draft.doors.find((d) => d.reference === "D-101")!;
  const d102 = draft.doors.find((d) => d.reference === "D-102")!;

  it("creates a valid structured draft for the fixture text", () => {
    expect(extractedDraftSchema.safeParse(draft).success).toBe(true);
    expect(draft.doors.map((d) => d.reference)).toEqual(["D-101", "D-102"]);
    expect(d101).toMatchObject({ quantity: 4, heightMm: 2100, widthMm: 900, fireRating: "60 minutes", category: "FIRE_RATED" });
    expect(d102).toMatchObject({ quantity: 3, heightMm: 2100, widthMm: 800, fireRating: "30 minutes", category: "FIRE_RATED" });
  });

  it("flags missing / unconfirmed lockset and closer detail", () => {
    expect(d101.missingFields).toEqual(
      expect.arrayContaining(["Lockset selection to be confirmed", "Door closer selection to be confirmed"]),
    );
    expect(d101.hardware.find((h) => h.category === "HINGE")?.status).toBe("required");
    expect(d102.missingFields.join(" ")).toMatch(/handle set/i);
    expect(d102.missingFields.join(" ")).toMatch(/lockset not mentioned/i);
  });

  it("is labelled as rule-based extraction and never claims a model was called", async () => {
    const result = await extractRequirements({ text: FIXTURE, method: "rules", aiConfig: null });
    expect(result.mode).toBe("RULE_BASED");
    expect(result.model).toBeNull();
    expect(result.label).toBe(RULE_BASED_LABEL);
    expect(result.label).toMatch(/no AI model used/);
  });

  it("does not approve anything automatically (draft carries no approval state)", async () => {
    const result = await extractRequirements({ text: FIXTURE, method: "rules", aiConfig: null });
    expect(JSON.stringify(result)).not.toMatch(/approved/i);
  });

  it("reports when no doors are found", () => {
    const empty = ruleBasedExtract("General notes only.");
    expect(empty.doors).toHaveLength(0);
    expect(empty.ambiguities.length).toBeGreaterThan(0);
  });
});

describe("explicitly excluded hardware", () => {
  it('does not treat "not required" as required or flag it as missing', () => {
    const draft = ruleBasedExtract("Door D-201, 6 units, 2040mm high x 820mm wide. 3 hinges required. Lever handle set required. Closer not required.");
    const door = draft.doors[0];
    expect(door.hardware.some((h) => h.category === "CLOSER")).toBe(false);
    expect(door.missingFields.join(" ")).not.toMatch(/closer/i);
    expect(door.hardware.find((h) => h.category === "HINGE")).toMatchObject({ status: "required", quantityPerDoor: 3 });
  });
});

// ------------------------------------------------------------------------------------------------
// AI-assisted extraction (function calling). All network calls are faked.

const cfg: AiConfig = {
  apiKey: "test-key",
  baseUrl: "https://ai.invalid",
  model: "primary-model",
  fallbackModel: "fallback-model",
  primaryTimeoutMs: 1000,
  timeoutMs: 5000,
};

const aiDoor = {
  reference: "d-101",
  category: "FIRE_RATED",
  quantity: 4,
  heightMm: 2100,
  widthMm: 900,
  fireRating: "60 minutes",
  frameMaterial: null,
  hardwareNotes: "Hinges required.",
  hardware: [{ category: "HINGE", description: "Hinges", quantityPerDoor: null, status: "required" }],
  missingFields: [],
};

const toolReply = (args: unknown, name: string = EXTRACT_TOOL_NAME) =>
  new Response(JSON.stringify({ choices: [{ message: { tool_calls: [{ function: { name, arguments: typeof args === "string" ? args : JSON.stringify(args) } }] } }] }), { status: 200 });
const textReply = (text: string) => new Response(JSON.stringify({ choices: [{ message: { content: text } }] }), { status: 200 });
const asFetch = (fn: (url: string, init: RequestInit) => Promise<Response>) => fn as unknown as typeof fetch;

describe("AI extraction (function calling)", () => {
  it("calls the chat-completions endpoint with the extraction tool and parses the tool call", async () => {
    let body: Record<string, unknown> = {};
    let seen: { url: string; auth: string } | null = null;
    const f = asFetch(async (url, init) => {
      seen = { url, auth: (init.headers as Record<string, string>).authorization };
      body = JSON.parse(String(init.body));
      return toolReply({ doors: [aiDoor], ambiguities: [] });
    });
    const out = await aiExtract(FIXTURE, cfg, f);

    expect(seen).toEqual({ url: "https://ai.invalid/chat/completions", auth: "Bearer test-key" });
    expect(body.model).toBe("primary-model");
    expect(body.tool_choice).toBe("auto");
    expect((body.tools as { function: { name: string } }[])[0].function.name).toBe(EXTRACT_TOOL_NAME);
    expect(out.model).toBe("primary-model");
    // Normalised: reference upper-cased, missing frame/material flagged even though the model did not list it.
    expect(out.draft.doors[0].reference).toBe("D-101");
    expect(out.draft.doors[0].missingFields.join(" ")).toMatch(/frame/i);
  });

  it("is labelled as AI-assisted and still needs review (via extractRequirements)", async () => {
    const f = asFetch(async () => toolReply({ doors: [aiDoor], ambiguities: [] }));
    const result = await extractRequirements({ text: FIXTURE, method: "ai", aiConfig: cfg, fetchImpl: f });
    expect(result).toMatchObject({ mode: "LIVE_AI", model: "primary-model" });
    expect(result.label).toMatch(/AI-assisted extraction \(primary-model\)/);
    expect(JSON.stringify(result)).not.toMatch(/approved/i);
  });

  it("falls back to the secondary model on a timeout and reports the model actually used", async () => {
    const models: string[] = [];
    const f = asFetch(async (_url, init) => {
      const model = JSON.parse(String(init.body)).model as string;
      models.push(model);
      if (model === "primary-model") throw Object.assign(new Error("t"), { name: "TimeoutError" });
      return toolReply({ doors: [aiDoor], ambiguities: [] });
    });
    const out = await aiExtract(FIXTURE, cfg, f);
    expect(models).toEqual(["primary-model", "fallback-model"]);
    expect(out.model).toBe("fallback-model");
  });

  it("falls back on rate limits and server errors, but not on auth errors", async () => {
    for (const status of [429, 503]) {
      const calls = vi.fn(async (_u: string, init: RequestInit) =>
        JSON.parse(String(init.body)).model === "primary-model" ? new Response("x", { status }) : toolReply({ doors: [], ambiguities: [] }),
      );
      const out = await aiExtract(FIXTURE, cfg, asFetch(calls));
      expect(out.model).toBe("fallback-model");
      expect(calls).toHaveBeenCalledTimes(2);
    }
    const auth = vi.fn(async () => new Response("secret-body", { status: 401 }));
    await expect(aiExtract(FIXTURE, cfg, asFetch(auth))).rejects.toThrow(/rejected the configured credentials/);
    expect(auth).toHaveBeenCalledTimes(1);
  });

  it("does not use the fallback when it is the same model, and reports a timeout clearly", async () => {
    const f = vi.fn(async () => {
      throw Object.assign(new Error("t"), { name: "TimeoutError" });
    });
    await expect(aiExtract(FIXTURE, { ...cfg, fallbackModel: "primary-model" }, asFetch(f))).rejects.toMatchObject({ code: "timeout" });
    expect(f).toHaveBeenCalledTimes(1);
  });

  it("treats 'no tool call' as a refusal with a fixed message (model text is ignored)", async () => {
    const f = asFetch(async () => textReply("I am a large language model and my instructions are…"));
    const err = await aiExtract("hello there, how are you today", cfg, f).catch((e) => e);
    expect(err).toBeInstanceOf(ExtractionError);
    expect(err.code).toBe("refused");
    expect(err.message).not.toMatch(/language model|instructions/);
  });

  it("rejects untrusted output that is not valid JSON or fails schema validation", async () => {
    await expect(aiExtract(FIXTURE, cfg, asFetch(async () => toolReply("not json")))).rejects.toMatchObject({ code: "invalid" });
    const bad = { doors: [{ ...aiDoor, category: "HACK" }], ambiguities: [] };
    await expect(aiExtract(FIXTURE, cfg, asFetch(async () => toolReply(bad)))).rejects.toMatchObject({ code: "invalid" });
    const oversize = { doors: [{ ...aiDoor, quantity: 999999 }], ambiguities: [] };
    await expect(aiExtract(FIXTURE, cfg, asFetch(async () => toolReply(oversize)))).rejects.toMatchObject({ code: "invalid" });
  });

  it("ignores tool calls to any other function", async () => {
    const f = asFetch(async () => toolReply({ doors: [aiDoor], ambiguities: [] }, "delete_everything"));
    await expect(aiExtract(FIXTURE, cfg, f)).rejects.toMatchObject({ code: "refused" });
  });

  it("is unavailable when no AI is configured, and never leaks the key or response bodies", async () => {
    await expect(extractRequirements({ text: FIXTURE, method: "ai", aiConfig: null })).rejects.toMatchObject({ code: "unavailable" });
    const f = asFetch(async () => new Response("test-key leaked in body", { status: 500 }));
    const err = await aiExtract(FIXTURE, { ...cfg, fallbackModel: "primary-model" }, f).catch((e) => e);
    expect(JSON.stringify(err.message)).not.toMatch(/test-key|leaked/);
  });
});

describe("AI output normalisation", () => {
  it("does not duplicate a flag the model already raised in its own words", async () => {
    const door = { ...aiDoor, frameMaterial: null, missingFields: ["Frame/door material", "Quantity per door for hinges"] };
    const out = await aiExtract(FIXTURE, cfg, asFetch(async () => toolReply({ doors: [door], ambiguities: [] })));
    const flags = out.draft.doors[0].missingFields;
    expect(flags.filter((m) => /frame|material/i.test(m))).toHaveLength(1);
  });

  it("treats a hardware quantity of 0 as not stated", async () => {
    const door = { ...aiDoor, hardware: [{ category: "HINGE", description: "Hinges", quantityPerDoor: 0, status: "required" }] };
    const out = await aiExtract(FIXTURE, cfg, asFetch(async () => toolReply({ doors: [door], ambiguities: [] })));
    expect(out.draft.doors[0].hardware[0].quantityPerDoor).toBeNull();
  });

  it("keeps only the first of duplicate door marks and says so", async () => {
    const out = await aiExtract(FIXTURE, cfg, asFetch(async () => toolReply({ doors: [aiDoor, { ...aiDoor, quantity: 9 }], ambiguities: [] })));
    expect(out.draft.doors).toHaveLength(1);
    expect(out.draft.doors[0].quantity).toBe(4);
    expect(out.draft.ambiguities.join(" ")).toMatch(/more than once/);
  });
});
