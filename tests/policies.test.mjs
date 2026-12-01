import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { policyHtml, CONTACT, POLICY_VERSION } from "../public/web/policies.mjs";

test("privacy and terms pages render their own text with a marked contact placeholder", () => {
  for (const en of [false, true]) {
    const privacy = policyHtml("privacy", en), terms = policyHtml("terms", en);
    assert.ok(privacy.includes(POLICY_VERSION) && terms.includes(POLICY_VERSION));
    assert.ok(privacy.includes("GPS") && privacy.length > 1500);
    assert.ok(terms.length > 800);
    for (const html of [privacy, terms]) assert.ok(html.includes(CONTACT.email.replace(/&/g, "&amp;").replace(/</g, "&lt;")));
  }
  assert.match(CONTACT.email, /^\[.*\]$/, "placeholder stays visibly marked until the operator fills it in");
  const v3 = readFileSync(new URL("../public/web/v3/v3.mjs", import.meta.url), "utf8");
  assert.ok(v3.includes("policyHtml(view,en)"));
  assert.ok(!v3.includes("Open the service for account, privacy information and preferences."));
});
