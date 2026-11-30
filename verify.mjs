import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const docsDir = path.join(__dirname, "docs");
const require = createRequire(import.meta.url);
const STL = require("./docs/stl-engine.js");
const EXIF = require("./docs/exif-engine.js");
const QR = require("./docs/qr-engine.js");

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

const newUtilityPages = [
  "csv-cleaner.html",
  "pdf-compressor-offline.html",
  "qr-code-generator-offline.html",
  "svg-to-png-offline.html",
  "free-invoice-generator-offline.html",
  "pdf-to-jpg-offline.html",
  "remove-exif-metadata-offline.html",
  "split-pdf-offline.html"
];

const htmlFiles = [
  "index.html",
  "csv-cleaner.html",
  "pdf-compressor-offline.html",
  "qr-code-generator-offline.html",
  "svg-to-png-offline.html",
  "free-invoice-generator-offline.html",
  "pdf-to-jpg-offline.html",
  "merge-pdf-offline.html",
  "split-pdf-offline.html",
  "images-to-pdf-private.html",
  "batch-image-compressor.html",
  "remove-exif-metadata-offline.html",
  "stl-analyzer-compressor.html",
  ...guideFiles,
  "privacy.html",
  "terms.html"
];

const toolPages = [
  "index.html",
  "csv-cleaner.html",
  "pdf-compressor-offline.html",
  "qr-code-generator-offline.html",
  "svg-to-png-offline.html",
  "free-invoice-generator-offline.html",
  "pdf-to-jpg-offline.html",
  "merge-pdf-offline.html",
  "split-pdf-offline.html",
  "images-to-pdf-private.html",
  "batch-image-compressor.html",
  "remove-exif-metadata-offline.html",
  "stl-analyzer-compressor.html"
];

const infraFiles = [
  "styles.css",
  "app.js",
  "stl-engine.js",
  "exif-engine.js",
  "qrcode.min.js",
  "qr-engine.js",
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

// 3b2. Check new utility pages have SoftwareApplication + FAQPage JSON-LD, canonical URL, OpenGraph & Monetag zone #12368902
for (const f of newUtilityPages) {
  check(`Utility SEO, SoftwareApplication + FAQPage JSON-LD & Monetag valid in docs/${f}`, () => {
    const html = fs.readFileSync(path.join(docsDir, f), "utf8");
    assert.ok(
      html.includes(`<link rel="canonical" href="https://devbox-zero-ops.github.io/localvault-tools/${f}"`),
      `Missing canonical URL in ${f}`
    );
    assert.ok(html.includes('property="og:title"'), `Missing og:title in ${f}`);
    assert.ok(html.includes('property="og:description"'), `Missing og:description in ${f}`);
    assert.ok(html.includes('property="og:url"'), `Missing og:url in ${f}`);
    assert.ok(html.includes("dataset.zone='12368902'"), `Missing Monetag zone 12368902 in ${f}`);
    assert.ok(html.includes('"@type": "SoftwareApplication"'), `Missing SoftwareApplication JSON-LD in ${f}`);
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

// 3d. Verify sitemap.xml contains all 18 live URLs
check("sitemap.xml contains all 18 live GitHub Pages URLs", () => {
  const xml = fs.readFileSync(path.join(docsDir, "sitemap.xml"), "utf8");
  const locs = [...xml.matchAll(/<loc>([^<]+)<\/loc>/gi)].map((m) => m[1]);
  assert.equal(locs.length, 18, `Expected 18 URLs in sitemap.xml, found ${locs.length}`);
  for (const url of locs) {
    assert.ok(url.startsWith("https://devbox-zero-ops.github.io/localvault-tools/"), `Unexpected sitemap host: ${url}`);
  }
  assert.ok(
    locs.includes("https://devbox-zero-ops.github.io/localvault-tools/csv-cleaner.html"),
    "Missing csv-cleaner.html in sitemap.xml"
  );
  assert.ok(
    locs.includes("https://devbox-zero-ops.github.io/localvault-tools/pdf-compressor-offline.html"),
    "Missing pdf-compressor-offline.html in sitemap.xml"
  );
  assert.ok(
    locs.includes("https://devbox-zero-ops.github.io/localvault-tools/qr-code-generator-offline.html"),
    "Missing qr-code-generator-offline.html in sitemap.xml"
  );
  assert.ok(
    locs.includes("https://devbox-zero-ops.github.io/localvault-tools/svg-to-png-offline.html"),
    "Missing svg-to-png-offline.html in sitemap.xml"
  );
  assert.ok(
    locs.includes("https://devbox-zero-ops.github.io/localvault-tools/free-invoice-generator-offline.html"),
    "Missing free-invoice-generator-offline.html in sitemap.xml"
  );
  assert.ok(
    locs.includes("https://devbox-zero-ops.github.io/localvault-tools/pdf-to-jpg-offline.html"),
    "Missing pdf-to-jpg-offline.html in sitemap.xml"
  );
  assert.ok(
    locs.includes("https://devbox-zero-ops.github.io/localvault-tools/remove-exif-metadata-offline.html"),
    "Missing remove-exif-metadata-offline.html in sitemap.xml"
  );
  assert.ok(
    locs.includes("https://devbox-zero-ops.github.io/localvault-tools/split-pdf-offline.html"),
    "Missing split-pdf-offline.html in sitemap.xml"
  );
});

// 3e. Verify pdf-to-jpg-offline.html specific engine, controls & SEO guide
check("pdf-to-jpg-offline.html includes pinned pdfjs-dist 3.11.174 + worker, JSZip, sample PDF & 450+ word guide", () => {
  const html = fs.readFileSync(path.join(docsDir, "pdf-to-jpg-offline.html"), "utf8");
  assert.ok(html.includes("pdfjs-dist@3.11.174/build/pdf.min.js"), "Missing pinned pdfjs-dist 3.11.174 script");
  assert.ok(html.includes("pdfjs-dist@3.11.174/build/pdf.worker.min.js"), "Missing matching pdf.worker.min.js");
  assert.ok(html.includes("jszip@3.10.1/dist/jszip.min.js"), "Missing JSZip 3.10.1");
  assert.ok(html.includes("Load Sample 2-Page PDF"), "Missing Load Sample 2-Page PDF button");
  assert.ok(html.includes("Download All as ZIP"), "Missing Download All as ZIP button");
  const proseMatch = html.match(/<article class="prose">([\s\S]*?)<\/article>/i);
  assert.ok(proseMatch, "Missing <article class=\"prose\"> guide");
  const words = proseMatch[1].replace(/<[^>]+>/g, " ").trim().split(/\s+/).filter(Boolean).length;
  assert.ok(words >= 450, `Expected >=450 words in prose guide, found ${words}`);
});

// 3f. Verify free-invoice-generator-offline.html engine, controls, inline JS syntax, 450+ word guide & footer links
check("free-invoice-generator-offline.html includes pdf-lib 1.17.1, controls, live preview, valid inline JS & 450+ word guide", () => {
  const html = fs.readFileSync(path.join(docsDir, "free-invoice-generator-offline.html"), "utf8");
  assert.ok(html.includes('<meta name="monetag" content="3c3fa21f944e1e0f07144e943ce7b930">'), "Missing Monetag meta tag");
  assert.ok(html.includes("pdf-lib@1.17.1/dist/pdf-lib.min.js"), "Missing pinned pdf-lib 1.17.1 script");
  assert.ok(html.includes("Load Sample Freelance Invoice"), "Missing Load Sample Freelance Invoice button");
  assert.ok(html.includes("Save My Business Defaults"), "Missing Save My Business Defaults button");
  assert.ok(html.includes("Load My Business Defaults"), "Missing Load My Business Defaults button");
  assert.ok(html.includes("Download Clean PDF Invoice (Zero Watermark)"), "Missing Download Clean PDF Invoice button");
  assert.ok(html.includes('id="inv-preview-sheet"'), "Missing live invoice preview sheet");
  assert.ok(html.includes("localStorage"), "Missing localStorage defaults logic");
  for (const cur of ["USD", "EUR", "GBP", "CAD", "AUD", "JPY"]) {
    assert.ok(html.includes(`value="${cur}"`), `Missing currency option ${cur}`);
  }

  const proseMatch = html.match(/<article class="prose">([\s\S]*?)<\/article>/i);
  assert.ok(proseMatch, 'Missing <article class="prose"> guide');
  const words = proseMatch[1].replace(/<[^>]+>/g, " ").trim().split(/\s+/).filter(Boolean).length;
  assert.ok(words >= 450, `Expected >=450 words in invoice prose guide, found ${words}`);

  // Validate inline JS syntax for all non-JSON-LD, non-src <script> blocks
  const inlineScripts = [...html.matchAll(/<script(?![^>]*(?:\bsrc=|type="application\/ld\+json"))[^>]*>([\s\S]*?)<\/script>/gi)];
  assert.ok(inlineScripts.length >= 2, "Expected Monetag + app inline <script> blocks");
  for (const m of inlineScripts) {
    new Function(m[1]);
  }

  // Confirm all HTML pages include footer link to free-invoice-generator-offline.html
  for (const f of htmlFiles) {
    const pageHtml = fs.readFileSync(path.join(docsDir, f), "utf8");
    assert.ok(
      pageHtml.includes("free-invoice-generator-offline.html"),
      `Missing internal link to free-invoice-generator-offline.html in docs/${f}`
    );
  }
});

// 3g. Verify svg-to-png-offline.html engine, controls, favicon pack, inline JS syntax, 450+ word guide & footer links
check("svg-to-png-offline.html includes JSZip 3.10.1, raster & favicon controls, live canvas, valid inline JS, 450+ word guide & site-wide links", () => {
  const html = fs.readFileSync(path.join(docsDir, "svg-to-png-offline.html"), "utf8");
  assert.ok(html.includes('<meta name="monetag" content="3c3fa21f944e1e0f07144e943ce7b930">'), "Missing Monetag meta tag");
  assert.ok(html.includes("jszip@3.10.1/dist/jszip.min.js"), "Missing pinned JSZip 3.10.1 script");
  assert.ok(html.includes("Load Sample SVG Logo"), "Missing Load Sample SVG Logo button");
  assert.ok(html.includes("Add Pasted SVG"), "Missing Add Pasted SVG button");
  assert.ok(html.includes("favicon-pack.zip"), "Missing favicon-pack.zip export");
  assert.ok(html.includes("site.webmanifest"), "Missing site.webmanifest generation");
  assert.ok(html.includes("svg-checkerboard"), "Missing checkerboard transparency backdrop");
  assert.ok(html.includes('id="svg-preview-canvas"'), "Missing live preview canvas");
  for (const size of ["16x16", "32x32", "48x48", "180x180", "192x192", "512x512"]) {
    assert.ok(html.includes(size), `Missing favicon size ${size}`);
  }
  for (const scale of ["1x", "2x", "4x", "8x"]) {
    assert.ok(html.includes(scale), `Missing scale preset ${scale}`);
  }

  const proseMatch = html.match(/<article class="prose">([\s\S]*?)<\/article>/i);
  assert.ok(proseMatch, 'Missing <article class="prose"> guide');
  const words = proseMatch[1].replace(/<[^>]+>/g, " ").trim().split(/\s+/).filter(Boolean).length;
  assert.ok(words >= 450, `Expected >=450 words in SVG prose guide, found ${words}`);

  const inlineScripts = [...html.matchAll(/<script(?![^>]*(?:\bsrc=|type="application\/ld\+json"))[^>]*>([\s\S]*?)<\/script>/gi)];
  assert.ok(inlineScripts.length >= 2, "Expected Monetag + app inline <script> blocks");
  for (const m of inlineScripts) {
    new Function(m[1]);
  }

  // Confirm all 16 HTML pages include internal link to svg-to-png-offline.html
  for (const f of htmlFiles) {
    const pageHtml = fs.readFileSync(path.join(docsDir, f), "utf8");
    assert.ok(
      pageHtml.includes("svg-to-png-offline.html"),
      `Missing internal link to svg-to-png-offline.html in docs/${f}`
    );
  }
});

// 3h. Verify qr-code-generator-offline.html engine, 4 modes, controls, inline JS syntax, 450+ word guide & site-wide links
check("qr-code-generator-offline.html includes offline QR engine, 4 modes, controls, valid inline JS, 450+ word guide & site-wide links", () => {
  const html = fs.readFileSync(path.join(docsDir, "qr-code-generator-offline.html"), "utf8");
  assert.ok(html.includes('<meta name="monetag" content="3c3fa21f944e1e0f07144e943ce7b930">'), "Missing Monetag meta tag");
  assert.ok(html.includes('src="qrcode.min.js"'), "Missing local qrcode.min.js script");
  assert.ok(html.includes('src="qr-engine.js"'), "Missing local qr-engine.js script");
  for (const mode of ["url", "wifi", "text", "vcard"]) {
    assert.ok(html.includes(`data-qr-mode="${mode}"`), `Missing QR mode tab: ${mode}`);
    assert.ok(html.includes(`data-qr-panel="${mode}"`), `Missing QR mode panel: ${mode}`);
  }
  for (const size of ["256", "512", "1024", "2048"]) {
    assert.ok(html.includes(`value="${size}"`), `Missing output size option ${size}`);
  }
  for (const ecc of ["L", "M", "Q", "H"]) {
    assert.ok(html.includes(`value="${ecc}"`), `Missing error correction option ${ecc}`);
  }
  assert.ok(html.includes("Download PNG"), "Missing Download PNG button");
  assert.ok(html.includes("Download SVG"), "Missing Download SVG button");
  assert.ok(html.includes("Load Sample"), "Missing Load Sample button");
  assert.ok(html.includes('id="qr-preview-canvas"'), "Missing live preview canvas");

  const proseMatch = html.match(/<article class="prose">([\s\S]*?)<\/article>/i);
  assert.ok(proseMatch, 'Missing <article class="prose"> guide');
  const words = proseMatch[1].replace(/<[^>]+>/g, " ").trim().split(/\s+/).filter(Boolean).length;
  assert.ok(words >= 450, `Expected >=450 words in QR prose guide, found ${words}`);

  const inlineScripts = [...html.matchAll(/<script(?![^>]*(?:\bsrc=|type="application\/ld\+json"))[^>]*>([\s\S]*?)<\/script>/gi)];
  assert.ok(inlineScripts.length >= 2, "Expected Monetag + app inline <script> blocks");
  for (const m of inlineScripts) {
    new Function(m[1]);
  }

  // Confirm all 17 HTML pages include internal link to qr-code-generator-offline.html
  for (const f of htmlFiles) {
    const pageHtml = fs.readFileSync(path.join(docsDir, f), "utf8");
    assert.ok(
      pageHtml.includes("qr-code-generator-offline.html"),
      `Missing internal link to qr-code-generator-offline.html in docs/${f}`
    );
  }
});

// 3i. Verify pdf-compressor-offline.html engine, 2 modes, presets, grayscale, sample PDF, inline JS syntax, 450+ word guide & site-wide links
check("pdf-compressor-offline.html includes PDF.js + pdf-lib, 2 modes, presets, grayscale, sample PDF, valid inline JS, 450+ word guide & site-wide links", () => {
  const html = fs.readFileSync(path.join(docsDir, "pdf-compressor-offline.html"), "utf8");
  assert.ok(html.includes('<meta name="monetag" content="3c3fa21f944e1e0f07144e943ce7b930">'), "Missing Monetag meta tag");
  assert.ok(html.includes("pdfjs-dist@3.11.174/build/pdf.min.js"), "Missing pinned pdfjs-dist 3.11.174 script");
  assert.ok(html.includes("pdfjs-dist@3.11.174/build/pdf.worker.min.js"), "Missing matching pdf.worker.min.js");
  assert.ok(html.includes("pdf-lib@1.17.1/dist/pdf-lib.min.js"), "Missing pinned pdf-lib 1.17.1 script");
  assert.ok(html.includes('data-pdfc-mode="reencode"'), "Missing reencode mode tab");
  assert.ok(html.includes('data-pdfc-mode="lossless"'), "Missing lossless mode tab");
  assert.ok(html.includes("useObjectStreams: true"), "Missing pdf-lib useObjectStreams: true option");
  for (const preset of ["light", "balanced", "maximum"]) {
    assert.ok(html.includes(`value="${preset}"`), `Missing compression preset option ${preset}`);
  }
  assert.ok(html.includes('id="pdfc-grayscale"'), "Missing grayscale toggle");
  assert.ok(html.includes("Load Sample PDF"), "Missing Load Sample PDF button");
  assert.ok(html.includes("Download Compressed PDF"), "Missing Download Compressed PDF button");
  assert.ok(html.includes('id="pdfc-saved-badge"'), "Missing % Saved badge");

  const proseMatch = html.match(/<article class="prose">([\s\S]*?)<\/article>/i);
  assert.ok(proseMatch, 'Missing <article class="prose"> guide');
  const words = proseMatch[1].replace(/<[^>]+>/g, " ").trim().split(/\s+/).filter(Boolean).length;
  assert.ok(words >= 450, `Expected >=450 words in PDF compressor prose guide, found ${words}`);

  const inlineScripts = [...html.matchAll(/<script(?![^>]*(?:\bsrc=|type="application\/ld\+json"))[^>]*>([\s\S]*?)<\/script>/gi)];
  assert.ok(inlineScripts.length >= 2, "Expected Monetag + app inline <script> blocks");
  for (const m of inlineScripts) {
    new Function(m[1]);
  }

  // Confirm all HTML pages include internal link to pdf-compressor-offline.html
  for (const f of htmlFiles) {
    const pageHtml = fs.readFileSync(path.join(docsDir, f), "utf8");
    assert.ok(
      pageHtml.includes("pdf-compressor-offline.html"),
      `Missing internal link to pdf-compressor-offline.html in docs/${f}`
    );
  }
});

// 3j. Verify csv-cleaner.html controls, zero CDN scripts, Gumroad link, inline JS syntax & index link
check("csv-cleaner.html includes pure vanilla JS cleaner, controls, sample button, Gumroad CTA & valid inline JS", () => {
  const html = fs.readFileSync(path.join(docsDir, "csv-cleaner.html"), "utf8");
  assert.ok(html.includes('<meta name="monetag" content="3c3fa21f944e1e0f07144e943ce7b930">'), "Missing Monetag meta tag");
  assert.ok(!html.includes("cdn.jsdelivr.net"), "csv-cleaner.html must have zero external CDN dependencies");
  assert.ok(html.includes("Load Sample Messy CSV"), "Missing Load Sample Messy CSV button");
  assert.ok(html.includes("Download Clean Excel-Ready CSV"), "Missing Download Clean Excel-Ready CSV button");
  assert.ok(html.includes("https://gumroadchen.gumroad.com/l/python-ops-bundle"), "Missing Gumroad Python Ops Bundle link");
  for (const id of ["opt-trim", "opt-empty", "opt-dedupe", "opt-nfkc", "opt-bom", "opt-dates", "csv-dedupe-col", "csv-preview-table"]) {
    assert.ok(html.includes(`id="${id}"`), `Missing control/element id="${id}"`);
  }

  const inlineScripts = [...html.matchAll(/<script(?![^>]*(?:\bsrc=|type="application\/ld\+json"))[^>]*>([\s\S]*?)<\/script>/gi)];
  assert.ok(inlineScripts.length >= 2, "Expected Monetag + app inline <script> blocks");
  for (const m of inlineScripts) {
    new Function(m[1]);
  }

  const indexHtml = fs.readFileSync(path.join(docsDir, "index.html"), "utf8");
  assert.ok(indexHtml.includes("csv-cleaner.html"), "Missing link to csv-cleaner.html in docs/index.html");
});

// 4c. Test QR engine payload builders (Wi-Fi, vCard 3.0), matrix encoding (L/M/Q/H), SVG export & contrast ratio
check("QR engine encodes URL, Wi-Fi, vCard 3.0 matrices across L/M/Q/H and builds valid vector SVG", () => {
  const wifi = QR.buildWifiPayload({ ssid: "Cafe;Guest:5G", encryption: "WPA", password: "Pass\\word;1", hidden: true });
  assert.equal(wifi, "WIFI:T:WPA;S:Cafe\\;Guest\\:5G;P:Pass\\\\word\\;1;H:true;;");

  const openWifi = QR.buildWifiPayload({ ssid: "PublicFree", encryption: "nopass", password: "ignored" });
  assert.equal(openWifi, "WIFI:T:NOPASS;S:PublicFree;;");

  const vcard = QR.buildVcardPayload({
    firstName: "Alex",
    lastName: "Rivera",
    org: "Harbor Roasters Co.",
    title: "Operations Manager",
    phone: "+1-555-0194",
    email: "alex@harborroasters.example",
    website: "https://harborroasters.example",
    address: "420 Market St, Seattle, WA"
  });
  assert.ok(vcard.startsWith("BEGIN:VCARD\nVERSION:3.0\n"), "Invalid vCard 3.0 header");
  assert.ok(vcard.includes("FN:Alex Rivera"), "Missing FN in vCard");
  assert.ok(vcard.includes("TEL;TYPE=CELL:+1-555-0194"), "Missing TEL in vCard");
  assert.ok(vcard.endsWith("\nEND:VCARD"), "Invalid vCard footer");

  for (const ecc of ["L", "M", "Q", "H"]) {
    const mat = QR.encodeMatrix("https://devbox-zero-ops.github.io/localvault-tools/qr-code-generator-offline.html", ecc);
    assert.ok(mat.count >= 21, `Invalid QR module count for ECC ${ecc}: ${mat.count}`);
    assert.equal(mat.ecc, ecc);
    const svg = QR.buildQrSvg(mat, { fgColor: "#0f172a", bgColor: "#ffffff", margin: 4, size: 1024 });
    assert.ok(svg.startsWith("<svg "), "SVG must start with <svg");
    assert.ok(svg.includes(`viewBox="0 0 ${mat.count + 8} ${mat.count + 8}"`), "SVG viewBox quiet-zone mismatch");
    assert.ok(svg.includes('width="1024" height="1024"'), "SVG width/height mismatch");
    assert.ok(svg.includes("<path d=\"M"), "SVG missing QR module path");
  }

  assert.ok(QR.contrastRatio("#0f172a", "#ffffff") > 15, "Dark-on-white contrast should be > 15");
  assert.ok(QR.contrastRatio("#e2e8f0", "#ffffff") < 2, "Light-on-white contrast should be < 2");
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

// 4b. Test JPEG EXIF/GPS parser & lossless APP1 segment stripper
check("JPEG EXIF/GPS parser detects camera & GPS tags and lossless stripper removes APP1 cleanly", () => {
  const sampleJpeg = EXIF.createSampleJpegWithExif();
  const before = EXIF.parseJpegMetadata(sampleJpeg);
  assert.equal(before.isJpeg, true, "Sample should be detected as JPEG");
  assert.equal(before.hasExif, true, "Sample should contain EXIF APP1");
  assert.equal(before.hasGps, true, "Sample should contain GPS IFD");
  assert.equal(before.make, "Canon", `Expected Make=Canon, got ${before.make}`);
  assert.equal(before.model, "EOS R6", `Expected Model=EOS R6, got ${before.model}`);
  assert.equal(before.software, "Firmware 1.8.0", `Expected Software=Firmware 1.8.0, got ${before.software}`);
  assert.equal(before.dateTaken, "2026:05:14 14:22:10", `Unexpected DateTime: ${before.dateTaken}`);
  assert.ok(before.gps && Math.abs(before.gps.lat - 37.775) < 1e-3, `Unexpected GPS lat: ${before.gps?.lat}`);
  assert.ok(before.gps && Math.abs(before.gps.lon - (-122.41944)) < 1e-3, `Unexpected GPS lon: ${before.gps?.lon}`);
  assert.ok(before.tagCount >= 9, `Expected >=9 tags, got ${before.tagCount}`);

  const stripped = EXIF.stripJpegMetadata(sampleJpeg);
  assert.ok(stripped.removedBytes > 0, "Expected removedBytes > 0");
  assert.ok(stripped.removedSegments.includes("APP1 (EXIF/XMP)"), "Expected APP1 in removedSegments");
  assert.equal(stripped.bytes[0], 0xff, "Stripped JPEG must start with 0xFF");
  assert.equal(stripped.bytes[1], 0xd8, "Stripped JPEG must start with SOI 0xD8");
  assert.equal(stripped.bytes[stripped.bytes.length - 2], 0xff, "Stripped JPEG must end with 0xFF");
  assert.equal(stripped.bytes[stripped.bytes.length - 1], 0xd9, "Stripped JPEG must end with EOI 0xD9");

  // Confirm no 0xFFE1 APP1 marker remains before SOS
  for (let i = 2; i + 1 < stripped.bytes.length; i++) {
    if (stripped.bytes[i] === 0xff && stripped.bytes[i + 1] === 0xda) break;
    assert.ok(
      !(stripped.bytes[i] === 0xff && stripped.bytes[i + 1] === 0xe1),
      `APP1 marker (0xFFE1) still found at byte offset ${i}`
    );
  }

  const after = EXIF.parseJpegMetadata(stripped.bytes);
  assert.equal(after.isJpeg, true, "Stripped output must remain valid JPEG");
  assert.equal(after.hasExif, false, "Stripped output must have hasExif=false");
  assert.equal(after.hasGps, false, "Stripped output must have hasGps=false");
  assert.equal(after.hasXmp, false, "Stripped output must have hasXmp=false");
  assert.equal(after.hasIptc, false, "Stripped output must have hasIptc=false");
  assert.equal(after.tagCount, 0, `Expected 0 metadata tags remaining, got ${after.tagCount}`);
  assert.equal(after.segmentsFound.length, 0, "Expected 0 metadata segments remaining");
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
