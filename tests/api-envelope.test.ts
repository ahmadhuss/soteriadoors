import { describe, expect, it } from "vitest";
import { buildEnvelope, newRequestId, paginatedData, resolveRequestId } from "@/lib/api/envelope";

const REQUIRED = ["http_status_code", "status_code", "status", "status_message", "message", "code", "requestId"];

describe("API response envelope", () => {
  it("success has the 7 mandatory fields + data", () => {
    const e = buildEnvelope({ httpStatus: 200, message: "Request completed successfully", code: "request_success", requestId: "req_abc123", data: { id: "x" } });
    expect(Object.keys(e)).toEqual([...REQUIRED, "data"]);
    expect(e).toMatchObject({ http_status_code: 200, status_code: 200, status: "OK", status_message: "success", code: "REQUEST_SUCCESS" });
  });

  it("omits data when there is no payload (no empty placeholder)", () => {
    const e = buildEnvelope({ httpStatus: 200, message: "ok", code: "OK", requestId: "req_1" });
    expect("data" in e).toBe(false);
    expect(Object.keys(e)).toEqual(REQUIRED);
  });

  it("errors use real error statuses and status_message 'error'", () => {
    const e = buildEnvelope({
      httpStatus: 422,
      message: "Validation failed",
      code: "VALIDATION_FAILED",
      requestId: "req_2",
      data: { fields: { username: ["Username is already taken"] } },
    });
    expect(e).toMatchObject({ http_status_code: 422, status: "UNPROCESSABLE_ENTITY", status_message: "error" });
    expect(e.data).toEqual({ fields: { username: ["Username is already taken"] } });
  });

  it("201 maps to CREATED and unknown 4xx/5xx still get a status identifier", () => {
    expect(buildEnvelope({ httpStatus: 201, message: "m", code: "c", requestId: "r" }).status).toBe("CREATED");
    expect(buildEnvelope({ httpStatus: 418, message: "m", code: "c", requestId: "r" }).status).toBe("CLIENT_ERROR");
    expect(buildEnvelope({ httpStatus: 599, message: "m", code: "c", requestId: "r" }).status).toBe("SERVER_ERROR");
  });

  it("paginated data is { items, pagination }", () => {
    expect(paginatedData([{ id: 1 }], { nextCursor: "c", hasMore: true })).toEqual({
      items: [{ id: 1 }],
      pagination: { nextCursor: "c", hasMore: true },
    });
  });

  it("request ids are generated, and only safe caller-supplied ids are honoured", () => {
    expect(newRequestId()).toMatch(/^req_[0-9a-f]{16}$/);
    expect(resolveRequestId("req_clientsupplied1")).toBe("req_clientsupplied1");
    expect(resolveRequestId("bad id<script>")).toMatch(/^req_/);
    expect(resolveRequestId(null)).toMatch(/^req_/);
  });
});
