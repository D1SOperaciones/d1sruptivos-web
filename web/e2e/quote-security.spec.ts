import { expect, test } from "@playwright/test";
import {
  allowedTurnstileHostnames,
  evaluateSiteverify,
} from "../src/lib/quote/turnstile";
import { render } from "@react-email/components";
import QuoteConfirmationEmail from "../src/emails/QuoteConfirmationEmail";
import { firstNameOf } from "../src/lib/quote/email";

/**
 * Unit tests (no browser, no server) for the security fixes of the
 * /api/quote review. They import the server modules directly. Only the
 * "desktop" project runs them: they do not depend on the viewport.
 */
test.beforeEach(() => {
  test.skip(test.info().project.name !== "desktop", "unit tests run once (desktop project)");
});

test.describe("Turnstile siteverify evaluation", () => {
  const prod = { action: "quote", hostnames: allowedTurnstileHostnames("https://www.d1sruptivos.com") };

  test("accepts a token for the expected action and hostname", () => {
    expect(evaluateSiteverify({ success: true, action: "quote", hostname: "www.d1sruptivos.com" }, prod)).toEqual({
      ok: true,
    });
    expect(evaluateSiteverify({ success: true, action: "quote", hostname: "d1sruptivos.com" }, prod)).toEqual({
      ok: true,
    });
  });

  test("rejects a real token with an empty or missing action", () => {
    for (const action of ["", undefined]) {
      const res = evaluateSiteverify({ success: true, action, hostname: "www.d1sruptivos.com" }, prod);
      expect(res).toEqual({ ok: false, reason: "invalid", codes: ["action-mismatch"] });
    }
  });

  test("rejects a token for another action", () => {
    const res = evaluateSiteverify({ success: true, action: "login", hostname: "www.d1sruptivos.com" }, prod);
    expect(res.ok).toBe(false);
  });

  test("rejects a token solved on another hostname in production", () => {
    for (const hostname of ["localhost", "evil.example", "d1sruptivos.com.evil.example", undefined]) {
      const res = evaluateSiteverify({ success: true, action: "quote", hostname }, prod);
      expect(res).toEqual({ ok: false, reason: "invalid", codes: ["hostname-mismatch"] });
    }
  });

  test("test secret responses (no action, example.com) pass only when checks are disabled", () => {
    const testResponse = { success: true, hostname: "example.com" };
    expect(evaluateSiteverify(testResponse, { action: null, hostnames: null })).toEqual({ ok: true });
    expect(evaluateSiteverify(testResponse, { action: "quote", hostnames: null }).ok).toBe(false);
  });

  test("failed verification keeps the invalid / unavailable distinction", () => {
    expect(evaluateSiteverify({ success: false, "error-codes": ["timeout-or-duplicate"] }, prod)).toEqual({
      ok: false,
      reason: "invalid",
      codes: ["timeout-or-duplicate"],
    });
    expect(evaluateSiteverify({ success: false, "error-codes": ["internal-error"] }, prod).ok).toBe(false);
    expect(evaluateSiteverify({}, prod).ok).toBe(false);
  });

  test("allowed hostnames include the apex/www twin", () => {
    expect(allowedTurnstileHostnames("https://www.d1sruptivos.com")).toEqual(["www.d1sruptivos.com", "d1sruptivos.com"]);
    expect(allowedTurnstileHostnames("https://d1sruptivos.com")).toEqual(["d1sruptivos.com", "www.d1sruptivos.com"]);
  });
});

test.describe("confirmation email first name (anti-relay)", () => {
  test("keeps plain first names, including accents, apostrophes, hyphens and initials", () => {
    expect(firstNameOf("María José Pérez")).toBe("María");
    expect(firstNameOf("O'Connor Smith")).toBe("O'Connor");
    expect(firstNameOf("Jean-Luc Picard")).toBe("Jean-Luc");
    expect(firstNameOf("J. Pérez")).toBe("J.");
    expect(firstNameOf("  Ana  ")).toBe("Ana");
  });

  test("drops anything that looks like a URL, domain, address or code", () => {
    for (const name of [
      "bit.ly/premio Gana",
      "evil.com",
      "https://evil.example",
      "www",
      "wwwevil",
      "user@evil.example",
      "Gana$1000",
      "1-800-PREMIO",
      "<script>",
      "Ａｂｃ／ｄｅｆ",
      "Supercalifragilisticoespialidoso",
      "",
    ]) {
      expect(firstNameOf(name), name).toBeNull();
    }
  });

  test("the rendered confirmation never contains the rejected name", async () => {
    const element = QuoteConfirmationEmail({
      firstName: firstNameOf("bit.ly/premio Gana"),
      services: ["Desarrollo web"],
    });
    const html = await render(element);
    expect(html).not.toContain("bit.ly");
    expect(html).toContain("¡Gracias!");
  });
});
