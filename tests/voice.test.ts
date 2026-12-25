// What Genie's replies sound like when read aloud.
import { test } from "node:test";
import assert from "node:assert/strict";
import { speakable } from "../src/app/voice";

test("spoken replies drop markdown, emoji and ids, and say rupees", () => {
  assert.equal(
    speakable("- **Rogan Josh** – ₹228 each 🍛\n[ids for tool calls: d_1=Rogan Josh]"),
    "- Rogan Josh – 228 rupees each",
  );
  assert.equal(speakable("Order update: out for delivery."), "Order update: out for delivery.");
});
