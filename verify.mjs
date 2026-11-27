import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const docsDir = path.join(__dirname, "docs");
const require = createRequire(import.meta.url);
const STL = require("./docs/stl-engine.js");

let passed = 0;
function check(name, fn) {
  fn();
  passed++;
  console.log(`PASS: ${name}`);
}

const guideFiles = [
  "guides/compress-ascii-stl-to-binary.html",
  "guides/merge-pdf-offline-no-upload.html",
  "guides/batch-compress-images-to-webp-zip.html"
];

const htmlFiles = [
  "index.html",
  "merge-pdf-offline.html",
  "images-to-pdf-private.html",
  "batch-image-compressor.html",
  "stl-analyzer-compressor.html",
  ...guideFiles,
  "privacy.html",
  "terms.html"
];

const toolPages = [
  "index.html",
  "merge-pdf-offline.html",
  "images-to-pdf-private.html",
  "batch-image-compressor.html",
  "stl-analyzer-compressor.html"
];

const infraFiles = [
  "styles.css",
  "app.js",
  "stl-engine.js",
  "ads-config.js",
  "sitemap.xml",
  "robots.txt",
  "_headers"
];

// 1. Check all files exist
check("All required docs/ files exist", () => {
  for (const f of [...htmlFiles, ...infraFiles]) {
    const full = path.join(docsDir, f);
    assert.ok(fs.existsSync(full), `Missing file: docs/${f}`);
  }
  assert.ok(fs.existsSync(path.join(__dirname, "README.md")), "Missing README.md");
  assert.ok(fs.existsSync(path.join(__dirname, "LICENSE")), "Missing LICENSE");
});

// 2. Check HTML metadata & JSON-LD
for (const f of htmlFiles) {
  check(`HTML SEO & JSON-LD valid in docs/${f}`, () => {
    const html = fs.readFileSync(path.join(docsDir, f), "utf8");
    const titleMatch = html.match(/<title>([^<]+)<\/title>/i);
    assert.ok(titleMatch && titleMatch[1].trim().length > 5, `Invalid <title> in ${f}`);

    const descMatch = html.match(/<meta\s+name="description"\s+content="([^"]+)"/i);
    assert.ok(descMatch && descMatch[1].trim().length > 20, `Invalid <meta description> in ${f}`);

    const ldMatches = [...html.matchAll(/<script\s+type="application\/ld\+json">([\s\S]*?)<\/script>/gi)];
    assert.ok(ldMatches.length >= 1, `Missing application/ld+json in ${f}`);
    for (const m of ldMatches) {
      const parsed = JSON.parse(m[1]);
      assert.equal(parsed["@context"], "https://schema.org", `Invalid @context in ${f}`);
      assert.ok(parsed["@type"], `Missing @type in ${f}`);
    }
  });
}

// 3. Check tool pages have ad slots and trust badge
for (const f of toolPages) {
  check(`Ad slots & trust badge present in docs/${f}`, () => {
    const html = fs.readFileSync(path.join(docsDir, f), "utf8");
    assert.ok(html.includes('data-slot="top-banner"'), `Missing top-banner slot in ${f}`);
    assert.ok(html.includes('data-slot="mid-native"'), `Missing mid-native slot in ${f}`);
    assert.ok(html.includes('data-slot="footer-banner"'), `Missing footer-banner slot in ${f}`);
    assert.ok(html.includes("100% Browser-Local"), `Missing trust badge in ${f}`);
    assert.ok(html.includes('src="ads-config.js"'), `Missing ads-config.js in ${f}`);
  });
}

// 3b. Check guide pages have FAQPage JSON-LD, canonical URL, OpenGraph, Monetag zone #12368902, and valid internal links
for (const f of guideFiles) {
  check(`Guide SEO, FAQPage JSON-LD, Monetag & links valid in docs/${f}`, () => {
    const html = fs.readFileSync(path.join(docsDir, f), "utf8");
    assert.ok(html.includes('<link rel="canonical" href="https://devbox-zero-ops.github.io/localvault-tools/guides/'), `Missing canonical URL in ${f}`);
    assert.ok(html.includes('property="og:title"'), `Missing og:title in ${f}`);
    assert.ok(html.includes('property="og:description"'), `Missing og:description in ${f}`);
    assert.ok(html.includes("dataset.zone='12368902'"), `Missing Monetag zone 12368902 in ${f}`);
    assert.ok(html.includes('"@type": "FAQPage"'), `Missing FAQPage JSON-LD in ${f}`);
  });
}

// 3c. Verify all relative href/src internal links across all HTML files resolve to existing files
check("All relative internal links across docs/ HTML files resolve cleanly", () => {
  for (const f of htmlFiles) {
    const filePath = path.join(docsDir, f);
    const html = fs.readFileSync(filePath, "utf8");
    const refs = [...html.matchAll(/(?:href|src)="([^"]+)"/gi)].map((m) => m[1]);
    for (const ref of refs) {
      if (/^(https?:|mailto:|tel:|#|data:|javascript:)/i.test(ref)) continue;
      const cleanRef = ref.split("#")[0].split("?")[0];
      if (!cleanRef) continue;
      const resolved = path.resolve(path.dirname(filePath), cleanRef);
      assert.ok(fs.existsSync(resolved), `Broken internal link "${ref}" in docs/${f}`);
    }
  }
});

// 3d. Verify sitemap.xml contains all 10 live URLs
check("sitemap.xml contains all 10 live GitHub Pages URLs", () => {
  const xml = fs.readFileSync(path.join(docsDir, "sitemap.xml"), "utf8");
  const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/gi)].map((m) => m[1]);
  assert.equal(locs.length, 10, `Expected 10 URLs in sitemap.xml, found ${locs.length}`);
  for (const url of locs) {
    assert.ok(url.startsWith("https://devbox-zero-ops.github.io/localvault-tools/"), `Unexpected sitemap host: ${url}`);
  }
});

// 4. Test STL ASCII parser, volume/surface math, print estimator & binary compression
check("STL ASCII 10x10x10mm cube parses to exact 1.00 cm³ volume & 6.00 cm² surface area", () => {
  const ascii = STL.createSampleCubeAsciiSTL(10);
  const asciiBytes = new TextEncoder().encode(ascii);
  const parsed = STL.parseSTL(asciiBytes);
  assert.equal(parsed.format, "ascii");
  assert.equal(parsed.triangleCount, 12);

  const analysis = STL.analyzeMesh(parsed);
  assert.ok(Math.abs(analysis.bounds.size.x - 10) < 1e-4, `Expected sizeX=10, got ${analysis.bounds.size.x}`);
  assert.ok(Math.abs(analysis.bounds.size.y - 10) < 1e-4, `Expected sizeY=10, got ${analysis.bounds.size.y}`);
  assert.ok(Math.abs(analysis.bounds.size.z - 10) < 1e-4, `Expected sizeZ=10, got ${analysis.bounds.size.z}`);
  assert.ok(Math.abs(analysis.volumeCm3 - 1.0) < 1e-5, `Expected volume=1.00 cm³, got ${analysis.volumeCm3}`);
  assert.ok(Math.abs(analysis.surfaceAreaCm2 - 6.0) < 1e-5, `Expected area=6.00 cm², got ${analysis.surfaceAreaCm2}`);

  const est = STL.estimatePrint(analysis.volumeCm3, "pla", { infillPct: 100, pricePerKg: 20 });
  assert.ok(Math.abs(est.solidWeightGrams - 1.24) < 1e-5, `Expected PLA solid weight 1.24g, got ${est.solidWeightGrams}`);
  assert.ok(Math.abs(est.estimatedCostUsd - 0.0248) < 1e-5, `Expected cost $0.0248, got ${est.estimatedCostUsd}`);

  const binaryBytes = STL.writeBinarySTL(parsed, "verify-cube");
  assert.equal(binaryBytes.byteLength, 84 + 12 * 50, "Binary STL byte length mismatch");
  assert.ok(
    binaryBytes.byteLength < asciiBytes.byteLength * 0.5,
    `Expected binary (${binaryBytes.byteLength} B) to be >50% smaller than ASCII (${asciiBytes.byteLength} B)`
  );

  // Round-trip binary STL parsing
  const reparsed = STL.parseSTL(binaryBytes);
  assert.equal(reparsed.format, "binary");
  assert.equal(reparsed.triangleCount, 12);
  const reAnalysis = STL.analyzeMesh(reparsed);
  assert.ok(Math.abs(reAnalysis.volumeCm3 - 1.0) < 1e-5, `Binary roundtrip volume mismatch: ${reAnalysis.volumeCm3}`);
  assert.ok(Math.abs(reAnalysis.surfaceAreaCm2 - 6.0) < 1e-5, `Binary roundtrip area mismatch: ${reAnalysis.surfaceAreaCm2}`);
});

// 5. Verify zero forbidden label strings across repository
check("Zero forbidden attribution strings across all project files", () => {
  const forbidden = [
    ["AI", "generated"].join("-"),
    ["AI", " ", "\u751f\u6210"].join(""),
    ["AI", "\u751f\u6210"].join("")
  ];

  function walk(dir) {
    const out = [];
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (entry.name === ".git" || entry.name === "node_modules") continue;
        out.push(...walk(full));
      } else {
        out.push(full);
      }
    }
    return out;
  }

  for (const filePath of walk(__dirname)) {
    const text = fs.readFileSync(filePath, "utf8");
    const lower = text.toLowerCase();
    for (const term of forbidden) {
      assert.ok(
        !lower.includes(term.toLowerCase()),
        `Forbidden string found in ${path.relative(__dirname, filePath)}`
      );
    }
  }
});

console.log(`\nALL ${passed} CHECKS PASSED.`);
