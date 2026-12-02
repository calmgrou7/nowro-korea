import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { policyHtml, CONTACT, POLICY_VERSION, businessLine } from "../public/web/policies.mjs";

test("privacy and terms pages render their own text with the operator business details", () => {
  for (const en of [false, true]) {
    const privacy = policyHtml("privacy", en), terms = policyHtml("terms", en);
    assert.ok(privacy.includes(POLICY_VERSION) && terms.includes(POLICY_VERSION));
    assert.ok(privacy.includes("GPS") && privacy.length > 1500);
    assert.ok(terms.length > 800);
    for (const html of [privacy, terms]) { assert.ok(html.includes(CONTACT.phone)); assert.ok(html.includes(CONTACT.registration)); assert.ok(!html.includes("입력 필요") && !html.includes("to be set")); }
  }
  const v3 = readFileSync(new URL("../public/web/v3/v3.mjs", import.meta.url), "utf8");
  assert.ok(v3.includes("policyHtml(view,en)"));
  assert.ok(!v3.includes("Open the service for account, privacy information and preferences."));
});

test("footer business line names company, representative, registration number, address and phone", () => {
  for (const en of [false, true]) {
    const line = businessLine(en);
    for (const part of [CONTACT.registration, CONTACT.phone, en ? "Chaeum Partners" : "채움파트너스", en ? "Lee Heonyoung" : "이헌영"]) assert.ok(line.includes(part), part);
  }
  const v3 = readFileSync(new URL("../public/web/v3/v3.mjs", import.meta.url), "utf8");
  assert.ok(v3.includes("businessLine(en)"));
});
