/**
 * LocalVault QR Code Engine — Zero-Network Static QR Payload, Matrix, SVG & Canvas Helper
 * Works in both Browser (window.LocalVaultQR) and Node.js (CommonJS).
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    const qrcodeLib = require("./qrcode.min.js");
    module.exports = factory(qrcodeLib);
  } else {
    root.LocalVaultQR = factory(root.qrcode);
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function (qrcodeLib) {
  "use strict";

  const VALID_ECC = new Set(["L", "M", "Q", "H"]);

  function getQrFactory() {
    const fn = qrcodeLib || (typeof globalThis !== "undefined" ? globalThis.qrcode : null);
    if (typeof fn !== "function") {
      throw new Error("QR encoder library is not loaded.");
    }
    if (fn.stringToBytesFuncs && fn.stringToBytesFuncs["UTF-8"]) {
      fn.stringToBytes = fn.stringToBytesFuncs["UTF-8"];
    }
    return fn;
  }

  function escapeWifiField(val) {
    return String(val || "").replace(/([\\;,:"])/g, "\\$1");
  }

  function buildWifiPayload(opts) {
    const ssid = String((opts && opts.ssid) || "").trim();
    if (!ssid) return "";
    const encryptionRaw = String((opts && opts.encryption) || "WPA").toUpperCase();
    const encryption = encryptionRaw === "WEP" || encryptionRaw === "NOPASS" ? encryptionRaw : "WPA";
    const password = encryption === "NOPASS" ? "" : String((opts && opts.password) || "");
    const hidden = Boolean(opts && opts.hidden);
    const parts = [
      `T:${encryption}`,
      `S:${escapeWifiField(ssid)}`
    ];
    if (encryption !== "NOPASS") {
      parts.push(`P:${escapeWifiField(password)}`);
    }
    if (hidden) {
      parts.push("H:true");
    }
    return `WIFI:${parts.join(";")};;`;
  }

  function escapeVcardField(val) {
    return String(val || "")
      .replace(/\\/g, "\\\\")
      .replace(/\r?\n/g, "\\n")
      .replace(/;/g, "\\;")
      .replace(/,/g, "\\,");
  }

  function buildVcardPayload(opts) {
    const first = String((opts && opts.firstName) || "").trim();
    const last = String((opts && opts.lastName) || "").trim();
    const org = String((opts && opts.org) || "").trim();
    const title = String((opts && opts.title) || "").trim();
    const phone = String((opts && opts.phone) || "").trim();
    const email = String((opts && opts.email) || "").trim();
    const website = String((opts && opts.website) || "").trim();
    const address = String((opts && opts.address) || "").trim();
    const note = String((opts && opts.note) || "").trim();

    const fullName = [first, last].filter(Boolean).join(" ") || org;
    if (!fullName && !phone && !email) return "";

    const lines = [
      "BEGIN:VCARD",
      "VERSION:3.0",
      `N:${escapeVcardField(last)};${escapeVcardField(first)};;;`,
      `FN:${escapeVcardField(fullName || "Contact")}`
    ];
    if (org) lines.push(`ORG:${escapeVcardField(org)}`);
    if (title) lines.push(`TITLE:${escapeVcardField(title)}`);
    if (phone) lines.push(`TEL;TYPE=CELL:${phone.replace(/[\r\n]/g, "")}`);
    if (email) lines.push(`EMAIL;TYPE=INTERNET:${email.replace(/[\r\n]/g, "")}`);
    if (website) lines.push(`URL:${website.replace(/[\r\n]/g, "")}`);
    if (address) lines.push(`ADR;TYPE=WORK:;;${escapeVcardField(address)};;;;`);
    if (note) lines.push(`NOTE:${escapeVcardField(note)}`);
    lines.push("END:VCARD");
    return lines.join("\n");
  }

  function encodeMatrix(text, eccLevel) {
    const payload = String(text || "");
    if (!payload.trim()) {
      throw new Error("Enter content to generate a QR code.");
    }
    const ecc = VALID_ECC.has(eccLevel) ? eccLevel : "M";
    const qrFactory = getQrFactory();
    const qr = qrFactory(0, ecc);
    qr.addData(payload, "Byte");
    qr.make();

    const count = qr.getModuleCount();
    const modules = [];
    for (let r = 0; r < count; r++) {
      const row = new Uint8Array(count);
      for (let c = 0; c < count; c++) {
        row[c] = qr.isDark(r, c) ? 1 : 0;
      }
      modules.push(row);
    }

    const version = Math.max(1, Math.round((count - 17) / 4));
    const byteLength = typeof TextEncoder !== "undefined"
      ? new TextEncoder().encode(payload).length
      : payload.length;

    return {
      count,
      version,
      ecc,
      byteLength,
      modules
    };
  }

  function sanitizeHexColor(color, fallback) {
    const raw = String(color || "").trim();
    return /^#[0-9a-fA-F]{6}$/.test(raw) ? raw : fallback;
  }

  function buildQrSvg(matrix, options) {
    const opts = options || {};
    const fgColor = sanitizeHexColor(opts.fgColor, "#0f172a");
    const bgColor = sanitizeHexColor(opts.bgColor, "#ffffff");
    const margin = Math.max(0, Math.min(12, Math.round(Number(opts.margin ?? 4))));
    const size = Math.max(64, Math.min(4096, Math.round(Number(opts.size ?? 512))));
    const count = matrix.count;
    const total = count + margin * 2;

    const pathSegments = [];
    for (let r = 0; r < count; r++) {
      const row = matrix.modules[r];
      let c = 0;
      while (c < count) {
        if (!row[c]) {
          c++;
          continue;
        }
        const start = c;
        while (c < count && row[c]) c++;
        const runLen = c - start;
        pathSegments.push(`M${start + margin},${r + margin}h${runLen}v1h-${runLen}z`);
      }
    }

    return [
      `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} ${total}" width="${size}" height="${size}" shape-rendering="crispEdges" role="img" aria-label="Static QR Code">`,
      `  <rect width="${total}" height="${total}" fill="${bgColor}" />`,
      `  <path d="${pathSegments.join("")}" fill="${fgColor}" />`,
      `</svg>`
    ].join("\n");
  }

  function renderQrToCanvas(canvas, matrix, options) {
    const opts = options || {};
    const fgColor = sanitizeHexColor(opts.fgColor, "#0f172a");
    const bgColor = sanitizeHexColor(opts.bgColor, "#ffffff");
    const margin = Math.max(0, Math.min(12, Math.round(Number(opts.margin ?? 4))));
    const size = Math.max(64, Math.min(4096, Math.round(Number(opts.size ?? 512))));
    const count = matrix.count;
    const total = count + margin * 2;

    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext("2d");
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = bgColor;
    ctx.fillRect(0, 0, size, size);

    const cellSize = size / total;
    ctx.fillStyle = fgColor;
    for (let r = 0; r < count; r++) {
      const row = matrix.modules[r];
      const y0 = Math.floor((r + margin) * cellSize);
      const y1 = Math.floor((r + margin + 1) * cellSize);
      const h = Math.max(1, y1 - y0);
      for (let c = 0; c < count; c++) {
        if (!row[c]) continue;
        const x0 = Math.floor((c + margin) * cellSize);
        const x1 = Math.floor((c + margin + 1) * cellSize);
        const w = Math.max(1, x1 - x0);
        ctx.fillRect(x0, y0, w, h);
      }
    }
    return canvas;
  }

  function hexToLuminance(hex) {
    const clean = sanitizeHexColor(hex, "#000000").slice(1);
    const channels = [
      parseInt(clean.slice(0, 2), 16) / 255,
      parseInt(clean.slice(2, 4), 16) / 255,
      parseInt(clean.slice(4, 6), 16) / 255
    ].map((c) => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4)));
    return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
  }

  function contrastRatio(hexA, hexB) {
    const l1 = hexToLuminance(hexA);
    const l2 = hexToLuminance(hexB);
    const lighter = Math.max(l1, l2);
    const darker = Math.min(l1, l2);
    return (lighter + 0.05) / (darker + 0.05);
  }

  return {
    escapeWifiField,
    buildWifiPayload,
    escapeVcardField,
    buildVcardPayload,
    encodeMatrix,
    buildQrSvg,
    renderQrToCanvas,
    contrastRatio
  };
});
