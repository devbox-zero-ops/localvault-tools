/**
 * LocalVault STL Engine — Pure JavaScript ASCII & Binary STL Parser,
 * Mesh Geometry Analyzer, Filament Estimator, and Binary STL Compressor.
 * Zero external dependencies. Works in both browser and Node.js.
 */
(function (root) {
  "use strict";

  const MATERIALS = {
    pla: { key: "pla", name: "PLA", density: 1.24, defaultPricePerKg: 20, type: "fdm" },
    petg: { key: "petg", name: "PETG", density: 1.27, defaultPricePerKg: 24, type: "fdm" },
    abs: { key: "abs", name: "ABS", density: 1.04, defaultPricePerKg: 22, type: "fdm" },
    resin: { key: "resin", name: "Standard Resin", density: 1.15, defaultPricePerKg: 35, type: "sla" }
  };

  function toArrayBuffer(input) {
    if (input instanceof ArrayBuffer) {
      return input;
    }
    if (ArrayBuffer.isView(input)) {
      return input.buffer.slice(input.byteOffset, input.byteOffset + input.byteLength);
    }
    throw new TypeError("Expected ArrayBuffer or TypedArray");
  }

  function decodeAscii(buffer, start, end) {
    const slice = new Uint8Array(buffer, start || 0, end !== undefined ? end - (start || 0) : undefined);
    if (typeof TextDecoder !== "undefined") {
      return new TextDecoder("utf-8", { fatal: false }).decode(slice);
    }
    let out = "";
    for (let i = 0; i < slice.length; i++) {
      out += String.fromCharCode(slice[i]);
    }
    return out;
  }

  function isBinarySTL(input) {
    const buffer = toArrayBuffer(input);
    if (buffer.byteLength < 84) {
      return false;
    }
    const view = new DataView(buffer);
    const triCount = view.getUint32(80, true);
    const expectedSize = 84 + triCount * 50;
    if (expectedSize === buffer.byteLength) {
      return true;
    }
    // Check if it looks like ASCII STL
    const head = decodeAscii(buffer, 0, Math.min(512, buffer.byteLength));
    if (/^\s*solid\b/i.test(head) && /\bfacet\s+normal\b/i.test(head)) {
      return false;
    }
    // Fallback: if byteLength is larger than expectedSize and not ASCII text
    return expectedSize <= buffer.byteLength && triCount > 0;
  }

  function parseBinarySTL(buffer) {
    const view = new DataView(buffer);
    if (buffer.byteLength < 84) {
      throw new Error("Invalid binary STL: file is smaller than 84 bytes.");
    }
    const triCount = view.getUint32(80, true);
    const expectedSize = 84 + triCount * 50;
    if (buffer.byteLength < expectedSize) {
      throw new Error(
        `Truncated binary STL: expected ${expectedSize} bytes for ${triCount} triangles, got ${buffer.byteLength}.`
      );
    }

    const headerStr = decodeAscii(buffer, 0, 80).replace(/\0+$/g, "").trim();
    const vertices = new Float32Array(triCount * 9);
    const normals = new Float32Array(triCount * 3);

    let offset = 84;
    for (let i = 0; i < triCount; i++) {
      const nIdx = i * 3;
      normals[nIdx] = view.getFloat32(offset, true);
      normals[nIdx + 1] = view.getFloat32(offset + 4, true);
      normals[nIdx + 2] = view.getFloat32(offset + 8, true);

      const vIdx = i * 9;
      vertices[vIdx] = view.getFloat32(offset + 12, true);
      vertices[vIdx + 1] = view.getFloat32(offset + 16, true);
      vertices[vIdx + 2] = view.getFloat32(offset + 20, true);

      vertices[vIdx + 3] = view.getFloat32(offset + 24, true);
      vertices[vIdx + 4] = view.getFloat32(offset + 28, true);
      vertices[vIdx + 5] = view.getFloat32(offset + 32, true);

      vertices[vIdx + 6] = view.getFloat32(offset + 36, true);
      vertices[vIdx + 7] = view.getFloat32(offset + 40, true);
      vertices[vIdx + 8] = view.getFloat32(offset + 44, true);

      offset += 50;
    }

    return {
      format: "binary",
      name: headerStr || "binary_mesh",
      triangleCount: triCount,
      vertices,
      normals,
      byteLength: buffer.byteLength
    };
  }

  function parseAsciiSTL(buffer) {
    const text = decodeAscii(buffer);
    const nameMatch = text.match(/^\s*solid\s+([^\r\n]*)/i);
    const name = nameMatch && nameMatch[1] ? nameMatch[1].trim() : "ascii_mesh";

    const vertexRegex =
      /vertex\s+([+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)\s+([+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)\s+([+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)/gi;
    const normalRegex =
      /facet\s+normal\s+([+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)\s+([+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)\s+([+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)/gi;

    const rawVertices = [];
    let match;
    while ((match = vertexRegex.exec(text)) !== null) {
      rawVertices.push(parseFloat(match[1]), parseFloat(match[2]), parseFloat(match[3]));
    }

    if (rawVertices.length === 0 || rawVertices.length % 9 !== 0) {
      throw new Error("Invalid ASCII STL: unable to extract complete triangle vertices.");
    }

    const triCount = rawVertices.length / 9;
    const vertices = Float32Array.from(rawVertices);
    const normals = new Float32Array(triCount * 3);

    let nCount = 0;
    while ((match = normalRegex.exec(text)) !== null && nCount < triCount) {
      const idx = nCount * 3;
      normals[idx] = parseFloat(match[1]);
      normals[idx + 1] = parseFloat(match[2]);
      normals[idx + 2] = parseFloat(match[3]);
      nCount++;
    }

    return {
      format: "ascii",
      name,
      triangleCount: triCount,
      vertices,
      normals,
      byteLength: buffer.byteLength
    };
  }

  function parseSTL(input) {
    const buffer = toArrayBuffer(input);
    if (isBinarySTL(buffer)) {
      return parseBinarySTL(buffer);
    }
    return parseAsciiSTL(buffer);
  }

  function analyzeMesh(parsed) {
    const { vertices, triangleCount } = parsed;
    let minX = Infinity, minY = Infinity, minZ = Infinity;
    let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
    let signedVolume6 = 0;
    let surfaceArea2 = 0;

    for (let i = 0; i < triangleCount; i++) {
      const o = i * 9;
      const ax = vertices[o], ay = vertices[o + 1], az = vertices[o + 2];
      const bx = vertices[o + 3], by = vertices[o + 4], bz = vertices[o + 5];
      const cx = vertices[o + 6], cy = vertices[o + 7], cz = vertices[o + 8];

      if (ax < minX) minX = ax; if (ax > maxX) maxX = ax;
      if (bx < minX) minX = bx; if (bx > maxX) maxX = bx;
      if (cx < minX) minX = cx; if (cx > maxX) maxX = cx;

      if (ay < minY) minY = ay; if (ay > maxY) maxY = ay;
      if (by < minY) minY = by; if (by > maxY) maxY = by;
      if (cy < minY) minY = cy; if (cy > maxY) maxY = cy;

      if (az < minZ) minZ = az; if (az > maxZ) maxZ = az;
      if (bz < minZ) minZ = bz; if (bz > maxZ) maxZ = bz;
      if (cz < minZ) minZ = cz; if (cz > maxZ) maxZ = cz;

      // Signed tetrahedron volume * 6 = a · (b × c)
      const bcx = by * cz - bz * cy;
      const bcy = bz * cx - bx * cz;
      const bcz = bx * cy - by * cx;
      signedVolume6 += ax * bcx + ay * bcy + az * bcz;

      // Triangle area * 2 = ||(b - a) × (c - a)||
      const abx = bx - ax, aby = by - ay, abz = bz - az;
      const acx = cx - ax, acy = cy - ay, acz = cz - az;
      const nx = aby * acz - abz * acy;
      const ny = abz * acx - abx * acz;
      const nz = abx * acy - aby * acx;
      surfaceArea2 += Math.sqrt(nx * nx + ny * ny + nz * nz);
    }

    if (triangleCount === 0) {
      minX = minY = minZ = maxX = maxY = maxZ = 0;
    }

    const volumeMm3 = Math.abs(signedVolume6) / 6;
    const volumeCm3 = volumeMm3 / 1000;
    const surfaceAreaMm2 = surfaceArea2 / 2;
    const surfaceAreaCm2 = surfaceAreaMm2 / 100;

    return {
      format: parsed.format,
      name: parsed.name,
      triangleCount,
      byteLength: parsed.byteLength,
      bounds: {
        min: { x: minX, y: minY, z: minZ },
        max: { x: maxX, y: maxY, z: maxZ },
        size: {
          x: maxX - minX,
          y: maxY - minY,
          z: maxZ - minZ
        }
      },
      volumeMm3,
      volumeCm3,
      surfaceAreaMm2,
      surfaceAreaCm2
    };
  }

  function estimatePrint(volumeCm3, materialKey, options) {
    const mat = MATERIALS[materialKey] || MATERIALS.pla;
    const opts = options || {};
    const pricePerKg =
      typeof opts.pricePerKg === "number" && opts.pricePerKg >= 0
        ? opts.pricePerKg
        : mat.defaultPricePerKg;
    const infillPct =
      typeof opts.infillPct === "number"
        ? Math.max(0, Math.min(100, opts.infillPct))
        : mat.type === "sla"
        ? 100
        : 20;

    const solidWeightGrams = volumeCm3 * mat.density;
    // Shell + top/bottom layers roughly account for 25% of volume in typical FDM prints
    const effectiveRatio =
      mat.type === "sla" || infillPct >= 100
        ? 1
        : 0.25 + 0.75 * (infillPct / 100);
    const estimatedWeightGrams = solidWeightGrams * effectiveRatio;
    const estimatedCostUsd = (estimatedWeightGrams / 1000) * pricePerKg;

    return {
      material: mat.name,
      materialKey: mat.key,
      density: mat.density,
      infillPct,
      pricePerKg,
      solidWeightGrams,
      estimatedWeightGrams,
      estimatedCostUsd
    };
  }

  function writeBinarySTL(parsed, headerText) {
    const triCount = parsed.triangleCount;
    const vertices = parsed.vertices;
    const normals = parsed.normals;
    const outBuffer = new ArrayBuffer(84 + triCount * 50);
    const outBytes = new Uint8Array(outBuffer);
    const view = new DataView(outBuffer);

    const header = (headerText || `LocalVault Binary STL: ${parsed.name || "mesh"}`).slice(0, 80);
    for (let i = 0; i < header.length; i++) {
      outBytes[i] = header.charCodeAt(i) & 0x7f;
    }

    view.setUint32(80, triCount, true);

    let offset = 84;
    for (let i = 0; i < triCount; i++) {
      const nIdx = i * 3;
      const vIdx = i * 9;

      let nx = normals ? normals[nIdx] : 0;
      let ny = normals ? normals[nIdx + 1] : 0;
      let nz = normals ? normals[nIdx + 2] : 0;

      // Recompute normal if missing or zero-length
      if (nx === 0 && ny === 0 && nz === 0) {
        const ax = vertices[vIdx], ay = vertices[vIdx + 1], az = vertices[vIdx + 2];
        const bx = vertices[vIdx + 3], by = vertices[vIdx + 4], bz = vertices[vIdx + 5];
        const cx = vertices[vIdx + 6], cy = vertices[vIdx + 7], cz = vertices[vIdx + 8];
        const ux = bx - ax, uy = by - ay, uz = bz - az;
        const vx = cx - ax, vy = cy - ay, vz = cz - az;
        nx = uy * vz - uz * vy;
        ny = uz * vx - ux * vz;
        nz = ux * vy - uy * vx;
        const len = Math.hypot(nx, ny, nz) || 1;
        nx /= len;
        ny /= len;
        nz /= len;
      }

      view.setFloat32(offset, nx, true);
      view.setFloat32(offset + 4, ny, true);
      view.setFloat32(offset + 8, nz, true);

      for (let k = 0; k < 9; k++) {
        view.setFloat32(offset + 12 + k * 4, vertices[vIdx + k], true);
      }
      view.setUint16(offset + 48, 0, true);
      offset += 50;
    }

    return outBytes;
  }

  function createSampleCubeAsciiSTL(sizeMm) {
    const s = typeof sizeMm === "number" && sizeMm > 0 ? sizeMm : 10;
    const faces = [
      // Bottom (z = 0, normal 0 0 -1)
      { n: [0, 0, -1], v: [[0, 0, 0], [0, s, 0], [s, s, 0]] },
      { n: [0, 0, -1], v: [[0, 0, 0], [s, s, 0], [s, 0, 0]] },
      // Top (z = s, normal 0 0 1)
      { n: [0, 0, 1], v: [[0, 0, s], [s, 0, s], [s, s, s]] },
      { n: [0, 0, 1], v: [[0, 0, s], [s, s, s], [0, s, s]] },
      // Front (y = 0, normal 0 -1 0)
      { n: [0, -1, 0], v: [[0, 0, 0], [s, 0, 0], [s, 0, s]] },
      { n: [0, -1, 0], v: [[0, 0, 0], [s, 0, s], [0, 0, s]] },
      // Back (y = s, normal 0 1 0)
      { n: [0, 1, 0], v: [[0, s, 0], [0, s, s], [s, s, s]] },
      { n: [0, 1, 0], v: [[0, s, 0], [s, s, s], [s, s, 0]] },
      // Left (x = 0, normal -1 0 0)
      { n: [-1, 0, 0], v: [[0, 0, 0], [0, 0, s], [0, s, s]] },
      { n: [-1, 0, 0], v: [[0, 0, 0], [0, s, s], [0, s, 0]] },
      // Right (x = s, normal 1 0 0)
      { n: [1, 0, 0], v: [[s, 0, 0], [s, s, 0], [s, s, s]] },
      { n: [1, 0, 0], v: [[s, 0, 0], [s, s, s], [s, 0, s]] }
    ];

    const lines = [`solid cube_${s}mm`];
    for (const f of faces) {
      lines.push(`  facet normal ${f.n[0]} ${f.n[1]} ${f.n[2]}`);
      lines.push("    outer loop");
      for (const p of f.v) {
        lines.push(`      vertex ${p[0].toFixed(6)} ${p[1].toFixed(6)} ${p[2].toFixed(6)}`);
      }
      lines.push("    endloop");
      lines.push("  endfacet");
    }
    lines.push(`endsolid cube_${s}mm`);
    return lines.join("\n") + "\n";
  }

  const api = {
    MATERIALS,
    isBinarySTL,
    parseSTL,
    analyzeMesh,
    estimatePrint,
    writeBinarySTL,
    createSampleCubeAsciiSTL
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = api;
  }
  root.LocalVaultSTL = api;
})(typeof globalThis !== "undefined" ? globalThis : window);
