#!/usr/bin/env node
// Builds site/ -> dist-site/ (Cloudflare Pages output), replacing {{OPERATOR}}, {{CONTACT_EMAIL}},
// {{EFFECTIVE_DATE}} and {{YEAR}}. Values come from environment variables so that no personal
// information lives in the repository. Fails if a required value is missing.
// It only writes files (never deletes). Cloudflare builds start from a clean checkout.
const fs = require("fs");
const path = require("path");

const src = path.join(__dirname, "..", "site");
const out = path.join(__dirname, "..", "dist-site");
const values = {
  OPERATOR: process.env.SITE_OPERATOR,
  CONTACT_EMAIL: process.env.SITE_CONTACT_EMAIL,
  EFFECTIVE_DATE: process.env.SITE_EFFECTIVE_DATE,
  YEAR: process.env.SITE_YEAR || String(new Date().getFullYear()),
};
const missing = Object.entries(values)
  .filter(([, v]) => !v)
  .map(([k]) => `SITE_${k}`);
if (missing.length) {
  console.error(`Missing environment variables: ${missing.join(", ")}`);
  process.exit(1);
}
const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

(function copy(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const from = path.join(dir, e.name);
    const to = path.join(out, path.relative(src, from));
    if (e.isDirectory()) {
      fs.mkdirSync(to, { recursive: true });
      copy(from);
      continue;
    }
    fs.mkdirSync(path.dirname(to), { recursive: true });
    if (/\.(html|txt)$/.test(e.name)) {
      const text = fs.readFileSync(from, "utf8").replace(/\{\{(\w+)\}\}/g, (m, k) => (k in values ? esc(values[k]) : m));
      fs.writeFileSync(to, text);
    } else {
      fs.copyFileSync(from, to);
    }
  }
})(src);
console.log(`Built ${out}`);
