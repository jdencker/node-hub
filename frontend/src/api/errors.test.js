import { describe, expect, it } from "vitest";
import { getApiErrorDetail, getApiErrorStatus } from "./errors";

describe("getApiErrorDetail", () => {
  it("reads the Hub's error envelope detail", () => {
    const error = {
      response: {
        status: 409,
        data: {
          code: "NODE_NOT_CONFIGURED",
          detail: "Node 'A-Node' is not configured",
        },
      },
    };

    expect(getApiErrorDetail(error, "fallback")).toBe(
      "Node 'A-Node' is not configured",
    );
  });

  it("falls back when the request never got a response", () => {
    expect(getApiErrorDetail(new Error("Network Error"), "fallback")).toBe("fallback");
    expect(getApiErrorDetail(undefined, "fallback")).toBe("fallback");
  });

  it("falls back when the body is not the Hub envelope", () => {
    const proxyErrorPage = {
      response: { status: 502, data: "<html>Bad Gateway</html>" },
    };
    const emptyDetail = { response: { status: 500, data: { detail: "" } } };

    expect(getApiErrorDetail(proxyErrorPage, "fallback")).toBe("fallback");
    expect(getApiErrorDetail(emptyDetail, "fallback")).toBe("fallback");
  });
});

describe("getApiErrorStatus", () => {
  it("returns the HTTP status of a failed request", () => {
    expect(getApiErrorStatus({ response: { status: 409 } })).toBe(409);
  });

  it("returns null when no response arrived", () => {
    expect(getApiErrorStatus(new Error("timeout"))).toBeNull();
  });
});
