"use strict";
const fs = require("fs");
const path = require("path");
eval(fs.readFileSync(path.join(__dirname, "engine.js"), "utf8"));
const E = globalThis.FitSendEngine;
const assert = (c, m) => {
  if (!c) throw new Error(m);
};

assert(E.kindOf("a.PNG") === "image", "png is image");
assert(E.kindOf("clip.mp4") === "packed", "mp4 packed");
assert(E.kindOf("notes.txt") === "zipCandidate", "txt zip");
assert(E.scaleKeepAspect(4000, 2000, 1000).w === 1000, "scale w");
assert(E.scaleKeepAspect(4000, 2000, 1000).h === 500, "keep aspect");
assert(E.capForHost("mail.google.com").name === "Gmail", "gmail host");
assert(E.capForHost("mail.google.com").target === 19000000, "gmail target");
assert(E.capForHost("discord.com").target === 10 * 1024 * 1024, "discord");

(async () => {
  const bytes = new TextEncoder().encode("hello notes\n".repeat(4000));
  const zip = await E.zipOne("notes.txt", bytes);
  assert(zip && zip[0] === 0x50 && zip[1] === 0x4b && zip[2] === 0x03 && zip[3] === 0x04, "zip header");
  assert(zip.length < bytes.length, "zip smaller than text");
  fs.writeFileSync("/tmp/fitsend-engine.zip", zip);
  console.log("ok", zip.length);
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
