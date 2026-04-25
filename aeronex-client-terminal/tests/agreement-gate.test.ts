import { describe, it, expect } from "vitest";
import {
  shouldRedirectToAgreement,
  isAlwaysAllowedPath,
  isProtectedPath,
} from "@/lib/agreement-gate";

describe("agreement-gate: isAlwaysAllowedPath", () => {
  it("allows /agreement/re-accept itself", () => {
    expect(isAlwaysAllowedPath("/agreement/re-accept")).toBe(true);
  });
  it("allows /login", () => {
    expect(isAlwaysAllowedPath("/login")).toBe(true);
  });
  it("allows /api/anything", () => {
    expect(isAlwaysAllowedPath("/api/me")).toBe(true);
  });
  it("does not allow /dashboard", () => {
    expect(isAlwaysAllowedPath("/dashboard")).toBe(false);
  });
});

describe("agreement-gate: isProtectedPath", () => {
  it("/ is protected", () => {
    expect(isProtectedPath("/")).toBe(true);
  });
  it("/dashboard is protected", () => {
    expect(isProtectedPath("/dashboard")).toBe(true);
  });
  it("/trade/anything is protected", () => {
    expect(isProtectedPath("/trade/EURUSD")).toBe(true);
  });
  it("/login is not on protected list", () => {
    // Note: /login also goes through the always-allow check first.
    expect(isProtectedPath("/login")).toBe(false);
  });
});

describe("agreement-gate: shouldRedirectToAgreement", () => {
  it("redirects when protected path + mustReAccept + no cookie", () => {
    expect(
      shouldRedirectToAgreement({ path: "/dashboard", mustReAccept: true, agreementOkCookie: undefined }),
    ).toBe(true);
  });
  it("does NOT redirect when cookie says ok", () => {
    expect(
      shouldRedirectToAgreement({ path: "/dashboard", mustReAccept: true, agreementOkCookie: "1" }),
    ).toBe(false);
  });
  it("does NOT redirect when mustReAccept=false", () => {
    expect(
      shouldRedirectToAgreement({ path: "/dashboard", mustReAccept: false, agreementOkCookie: undefined }),
    ).toBe(false);
  });
  it("does NOT redirect on the agreement page itself", () => {
    expect(
      shouldRedirectToAgreement({ path: "/agreement/re-accept", mustReAccept: true, agreementOkCookie: undefined }),
    ).toBe(false);
  });
  it("does NOT redirect on /login", () => {
    expect(
      shouldRedirectToAgreement({ path: "/login", mustReAccept: true, agreementOkCookie: undefined }),
    ).toBe(false);
  });
  it("does NOT redirect on /api/* paths", () => {
    expect(
      shouldRedirectToAgreement({ path: "/api/agreement", mustReAccept: true, agreementOkCookie: undefined }),
    ).toBe(false);
  });
  it("does NOT redirect on unrelated unprotected paths", () => {
    expect(
      shouldRedirectToAgreement({ path: "/some-marketing-page", mustReAccept: true, agreementOkCookie: undefined }),
    ).toBe(false);
  });
});
