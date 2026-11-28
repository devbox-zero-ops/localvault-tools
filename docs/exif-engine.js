/**
 * LocalVault EXIF Engine — Zero-dependency JPEG Metadata Parser & Lossless Stripper
 * Works in both Browser (window.LocalVaultEXIF) and Node.js (CommonJS).
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) {
    module.exports = factory();
  } else {
    root.LocalVaultEXIF = factory();
  }
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  const EXIF_HEADER = [0x45, 0x78, 0x69, 0x66, 0x00, 0x00]; // "Exif\0\0"
  const XMP_PREFIX = "http://ns.adobe.com/xap/1.0/";
  const XMP_EXT_PREFIX = "http://ns.adobe.com/xmp/extension/";
  const PHOTOSHOP_PREFIX = "Photoshop 3.0";

  function readAscii(view, offset, length) {
    let out = "";
    const end = Math.min(view.byteLength, offset + length);
    for (let i = offset; i < end; i++) {
      const code = view.getUint8(i);
      if (code === 0) break;
      out += String.fromCharCode(code);
    }
    return out.trim();
  }

  function hasPrefix(bytes, offset, prefixBytes) {
    if (offset + prefixBytes.length > bytes.length) return false;
    for (let i = 0; i < prefixBytes.length; i++) {
      if (bytes[offset + i] !== prefixBytes[i]) return false;
    }
    return true;
  }

  function readTiffString(view, tiffStart, entryOffset, count, littleEndian) {
    if (count <= 0) return "";
    let dataOffset;
    if (count <= 4) {
      dataOffset = entryOffset + 8;
    } else {
      dataOffset = tiffStart + view.getUint32(entryOffset + 8, littleEndian);
    }
    if (dataOffset < tiffStart || dataOffset >= view.byteLength) return "";
    return readAscii(view, dataOffset, count);
  }

  function readTiffRational(view, offset, littleEndian) {
    if (offset + 8 > view.byteLength) return NaN;
    const num = view.getUint32(offset, littleEndian);
    const den = view.getUint32(offset + 4, littleEndian);
    return den === 0 ? 0 : num / den;
  }

  function readGpsCoord(view, tiffStart, entryOffset, count, littleEndian) {
    if (count < 3) return null;
    const valOffset = tiffStart + view.getUint32(entryOffset + 8, littleEndian);
    if (valOffset < tiffStart || valOffset + 24 > view.byteLength) return null;
    const deg = readTiffRational(view, valOffset, littleEndian);
    const min = readTiffRational(view, valOffset + 8, littleEndian);
    const sec = readTiffRational(view, valOffset + 16, littleEndian);
    if (!Number.isFinite(deg) || !Number.isFinite(min) || !Number.isFinite(sec)) return null;
    return deg + min / 60 + sec / 3600;
  }

  function parseIfd(view, tiffStart, ifdOffset, littleEndian) {
    const absOffset = tiffStart + ifdOffset;
    if (absOffset < tiffStart || absOffset + 2 > view.byteLength) {
      return { entries: [], count: 0 };
    }
    const count = view.getUint16(absOffset, littleEndian);
    const entries = [];
    for (let i = 0; i < count; i++) {
      const entryOffset = absOffset + 2 + i * 12;
      if (entryOffset + 12 > view.byteLength) break;
      const tag = view.getUint16(entryOffset, littleEndian);
      const type = view.getUint16(entryOffset + 2, littleEndian);
      const valCount = view.getUint32(entryOffset + 4, littleEndian);
      const valueOrOffset = view.getUint32(entryOffset + 8, littleEndian);
      entries.push({ tag, type, count: valCount, valueOrOffset, entryOffset });
    }
    return { entries, count: entries.length };
  }

  function parseExifPayload(view, payloadStart, payloadLength) {
    const result = {
      make: null,
      model: null,
      software: null,
      dateTaken: null,
      hasGps: false,
      gps: null,
      tagCount: 0
    };

    const tiffStart = payloadStart + 6; // Skip "Exif\0\0"
    if (tiffStart + 8 > payloadStart + payloadLength || tiffStart + 8 > view.byteLength) {
      return result;
    }

    const endianMarker = view.getUint16(tiffStart, false);
    if (endianMarker !== 0x4949 && endianMarker !== 0x4d4d) {
      return result;
    }
    const littleEndian = endianMarker === 0x4949;
    const magic = view.getUint16(tiffStart + 2, littleEndian);
    if (magic !== 0x002a) return result;

    const ifd0Offset = view.getUint32(tiffStart + 4, littleEndian);
    const ifd0 = parseIfd(view, tiffStart, ifd0Offset, littleEndian);
    result.tagCount += ifd0.count;

    let exifIfdOffset = null;
    let gpsIfdOffset = null;

    for (const e of ifd0.entries) {
      if (e.tag === 0x010f) {
        const val = readTiffString(view, tiffStart, e.entryOffset, e.count, littleEndian);
        if (val) result.make = val;
      } else if (e.tag === 0x0110) {
        const val = readTiffString(view, tiffStart, e.entryOffset, e.count, littleEndian);
        if (val) result.model = val;
      } else if (e.tag === 0x0131) {
        const val = readTiffString(view, tiffStart, e.entryOffset, e.count, littleEndian);
        if (val) result.software = val;
      } else if (e.tag === 0x0132 && !result.dateTaken) {
        const val = readTiffString(view, tiffStart, e.entryOffset, e.count, littleEndian);
        if (val) result.dateTaken = val;
      } else if (e.tag === 0x8769) {
        exifIfdOffset = e.valueOrOffset;
      } else if (e.tag === 0x8825) {
        gpsIfdOffset = e.valueOrOffset;
      }
    }

    if (exifIfdOffset !== null) {
      const exifIfd = parseIfd(view, tiffStart, exifIfdOffset, littleEndian);
      result.tagCount += exifIfd.count;
      for (const e of exifIfd.entries) {
        if (e.tag === 0x9003 || (e.tag === 0x9004 && !result.dateTaken)) {
          const val = readTiffString(view, tiffStart, e.entryOffset, e.count, littleEndian);
          if (val) result.dateTaken = val;
        }
      }
    }

    if (gpsIfdOffset !== null) {
      const gpsIfd = parseIfd(view, tiffStart, gpsIfdOffset, littleEndian);
      if (gpsIfd.count > 0) {
        result.hasGps = true;
        result.tagCount += gpsIfd.count;
        let latRef = "N";
        let lonRef = "E";
        let lat = null;
        let lon = null;
        for (const e of gpsIfd.entries) {
          if (e.tag === 0x0001) {
            const ref = readTiffString(view, tiffStart, e.entryOffset, e.count, littleEndian);
            if (ref) latRef = ref.toUpperCase();
          } else if (e.tag === 0x0002) {
            lat = readGpsCoord(view, tiffStart, e.entryOffset, e.count, littleEndian);
          } else if (e.tag === 0x0003) {
            const ref = readTiffString(view, tiffStart, e.entryOffset, e.count, littleEndian);
            if (ref) lonRef = ref.toUpperCase();
          } else if (e.tag === 0x0004) {
            lon = readGpsCoord(view, tiffStart, e.entryOffset, e.count, littleEndian);
          }
        }
        if (lat !== null && lon !== null) {
          const signedLat = latRef === "S" ? -lat : lat;
          const signedLon = lonRef === "W" ? -lon : lon;
          result.gps = {
            lat: signedLat,
            lon: signedLon,
            formatted: `${Math.abs(signedLat).toFixed(5)}° ${latRef}, ${Math.abs(signedLon).toFixed(5)}° ${lonRef}`
          };
        }
      }
    }

    return result;
  }

  function toUint8Array(input) {
    if (input instanceof Uint8Array) return input;
    if (input instanceof ArrayBuffer) return new Uint8Array(input);
    if (ArrayBuffer.isView(input)) {
      return new Uint8Array(input.buffer, input.byteOffset, input.byteLength);
    }
    throw new TypeError("Expected ArrayBuffer or TypedArray");
  }

  /**
   * Inspects a JPEG buffer for EXIF, GPS, XMP, IPTC, and COM metadata segments.
   */
  function parseJpegMetadata(buffer) {
    const bytes = toUint8Array(buffer);
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

    const report = {
      isJpeg: false,
      make: null,
      model: null,
      software: null,
      dateTaken: null,
      hasGps: false,
      gps: null,
      hasExif: false,
      hasXmp: false,
      hasIptc: false,
      hasComment: false,
      segmentsFound: [],
      tagCount: 0
    };

    if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) {
      return report;
    }
    report.isJpeg = true;

    let offset = 2;
    while (offset + 1 < bytes.length) {
      if (bytes[offset] !== 0xff) break;
      while (offset < bytes.length && bytes[offset] === 0xff) offset++;
      if (offset >= bytes.length) break;

      const marker = bytes[offset++];
      // EOI or SOS: stop scanning headers
      if (marker === 0xd9 || marker === 0xda) break;
      // Standalone markers without length
      if ((marker >= 0xd0 && marker <= 0xd8) || marker === 0x01) continue;

      if (offset + 2 > bytes.length) break;
      const segLength = view.getUint16(offset, false);
      if (segLength < 2 || offset + segLength > bytes.length) break;

      const payloadStart = offset + 2;
      const payloadLength = segLength - 2;

      if (marker === 0xe1) {
        // APP1: EXIF or XMP
        if (hasPrefix(bytes, payloadStart, EXIF_HEADER)) {
          report.hasExif = true;
          if (!report.segmentsFound.includes("EXIF (APP1)")) {
            report.segmentsFound.push("EXIF (APP1)");
          }
          const exif = parseExifPayload(view, payloadStart, payloadLength);
          if (exif.make && !report.make) report.make = exif.make;
          if (exif.model && !report.model) report.model = exif.model;
          if (exif.software && !report.software) report.software = exif.software;
          if (exif.dateTaken && !report.dateTaken) report.dateTaken = exif.dateTaken;
          if (exif.hasGps) {
            report.hasGps = true;
            if (exif.gps && !report.gps) report.gps = exif.gps;
            if (!report.segmentsFound.includes("GPS Location")) {
              report.segmentsFound.push("GPS Location");
            }
          }
          report.tagCount += Math.max(1, exif.tagCount);
        } else {
          const headStr = readAscii(view, payloadStart, Math.min(40, payloadLength));
          if (headStr.startsWith(XMP_PREFIX) || headStr.startsWith(XMP_EXT_PREFIX)) {
            report.hasXmp = true;
            report.tagCount += 1;
            if (!report.segmentsFound.includes("XMP (APP1)")) {
              report.segmentsFound.push("XMP (APP1)");
            }
          } else {
            report.tagCount += 1;
            if (!report.segmentsFound.includes("APP1 Metadata")) {
              report.segmentsFound.push("APP1 Metadata");
            }
          }
        }
      } else if (marker === 0xed) {
        // APP13: IPTC / Photoshop IRB
        const headStr = readAscii(view, payloadStart, Math.min(20, payloadLength));
        report.hasIptc = true;
        report.tagCount += 1;
        const label = headStr.startsWith(PHOTOSHOP_PREFIX) ? "IPTC / Photoshop (APP13)" : "IPTC (APP13)";
        if (!report.segmentsFound.includes(label)) {
          report.segmentsFound.push(label);
        }
      } else if (marker === 0xec) {
        report.tagCount += 1;
        if (!report.segmentsFound.includes("Picture Info (APP12)")) {
          report.segmentsFound.push("Picture Info (APP12)");
        }
      } else if (marker === 0xfe) {
        report.hasComment = true;
        report.tagCount += 1;
        if (!report.segmentsFound.includes("JPEG Comment (COM)")) {
          report.segmentsFound.push("JPEG Comment (COM)");
        }
      }

      offset += segLength;
    }

    return report;
  }

  /**
   * Losslessly strips EXIF, GPS, XMP, IPTC, COM, and non-essential APP metadata
   * segments from a JPEG while keeping compressed pixel scan data untouched.
   */
  function stripJpegMetadata(buffer) {
    const bytes = toUint8Array(buffer);
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

    if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) {
      throw new Error("Input is not a valid JPEG file (missing SOI marker).");
    }

    const keptChunks = [bytes.slice(0, 2)]; // SOI
    const removedSegments = [];
    let removedBytes = 0;

    let offset = 2;
    while (offset < bytes.length) {
      if (bytes[offset] !== 0xff) {
        // Unexpected raw data; preserve rest to avoid corrupting stream
        keptChunks.push(bytes.slice(offset));
        break;
      }

      const markerStart = offset;
      while (offset < bytes.length && bytes[offset] === 0xff) offset++;
      if (offset >= bytes.length) break;

      const marker = bytes[offset++];

      // SOS (0xDA): copy marker + entire entropy-coded image stream through EOI verbatim
      if (marker === 0xda) {
        keptChunks.push(bytes.slice(markerStart));
        break;
      }

      // EOI (0xD9) or standalone restart/TEM markers
      if (marker === 0xd9) {
        keptChunks.push(bytes.slice(markerStart, offset));
        break;
      }
      if ((marker >= 0xd0 && marker <= 0xd8) || marker === 0x01) {
        keptChunks.push(bytes.slice(markerStart, offset));
        continue;
      }

      if (offset + 2 > bytes.length) {
        keptChunks.push(bytes.slice(markerStart));
        break;
      }

      const segLength = view.getUint16(offset, false);
      const segEnd = offset + segLength;
      if (segLength < 2 || segEnd > bytes.length) {
        keptChunks.push(bytes.slice(markerStart));
        break;
      }

      // Strip APP1 (EXIF/XMP), APP3-APP13 (IPTC/Photoshop/Ducky/Meta), APP15, and COM (0xFE).
      // Preserve APP0 (0xE0 JFIF), APP2 (0xE2 ICC color profile), APP14 (0xEE Adobe color space),
      // and all coding/quantization/frame markers.
      const shouldStrip =
        marker === 0xe1 ||
        (marker >= 0xe3 && marker <= 0xed) ||
        marker === 0xef ||
        marker === 0xfe;

      if (shouldStrip) {
        removedBytes += segEnd - markerStart;
        if (marker === 0xe1) removedSegments.push("APP1 (EXIF/XMP)");
        else if (marker === 0xed) removedSegments.push("APP13 (IPTC)");
        else if (marker === 0xfe) removedSegments.push("COM (Comment)");
        else removedSegments.push(`APP${marker - 0xe0}`);
      } else {
        keptChunks.push(bytes.slice(markerStart, segEnd));
      }

      offset = segEnd;
    }

    const totalLen = keptChunks.reduce((sum, chunk) => sum + chunk.length, 0);
    const out = new Uint8Array(totalLen);
    let writePos = 0;
    for (const chunk of keptChunks) {
      out.set(chunk, writePos);
      writePos += chunk.length;
    }

    return {
      bytes: out,
      removedSegments,
      removedBytes
    };
  }

  /**
   * Builds a compact APP1 EXIF segment containing camera info, date taken,
   * software, and GPS coordinates — used for unit tests and in-browser demo.
   */
  function buildSampleExifSegment() {
    const parts = [];
    const buf = new ArrayBuffer(512);
    const u8 = new Uint8Array(buf);
    const dv = new DataView(buf);
    const le = true; // Little-endian TIFF ("II")

    // Helper to write ASCII string with trailing NUL
    let dataCursor = 0;
    function writeStr(str) {
      const start = dataCursor;
      for (let i = 0; i < str.length; i++) {
        u8[start + i] = str.charCodeAt(i);
      }
      u8[start + str.length] = 0;
      dataCursor += str.length + 1;
      return { offset: start, count: str.length + 1 };
    }

    // Reserve TIFF header (8 bytes) + IFD0 (2 + 6*12 + 4 = 78 bytes) + GPS IFD (2 + 4*12 + 4 = 54 bytes)
    const tiffStart = 0;
    // TIFF Header
    u8[0] = 0x49; u8[1] = 0x49; // "II"
    dv.setUint16(2, 0x002a, le);
    dv.setUint32(4, 8, le); // IFD0 at offset 8

    const ifd0Offset = 8;
    const ifd0Entries = 5; // Make, Model, Software, DateTime, GPSInfoIFDPointer
    const gpsIfdOffset = ifd0Offset + 2 + ifd0Entries * 12 + 4; // 8 + 66 = 74
    const gpsEntries = 4; // LatRef, Lat, LonRef, Lon
    dataCursor = gpsIfdOffset + 2 + gpsEntries * 12 + 4; // 74 + 54 = 128

    const makeRef = writeStr("Canon");
    const modelRef = writeStr("EOS R6");
    const swRef = writeStr("Firmware 1.8.0");
    const dtRef = writeStr("2026:05:14 14:22:10");

    // GPS Lat (37° 46' 30" N) & Lon (122° 25' 10" W)
    const latOffset = dataCursor;
    dv.setUint32(dataCursor, 37, le); dv.setUint32(dataCursor + 4, 1, le);
    dv.setUint32(dataCursor + 8, 46, le); dv.setUint32(dataCursor + 12, 1, le);
    dv.setUint32(dataCursor + 16, 30, le); dv.setUint32(dataCursor + 20, 1, le);
    dataCursor += 24;

    const lonOffset = dataCursor;
    dv.setUint32(dataCursor, 122, le); dv.setUint32(dataCursor + 4, 1, le);
    dv.setUint32(dataCursor + 8, 25, le); dv.setUint32(dataCursor + 12, 1, le);
    dv.setUint32(dataCursor + 16, 10, le); dv.setUint32(dataCursor + 20, 1, le);
    dataCursor += 24;

    // Write IFD0
    dv.setUint16(ifd0Offset, ifd0Entries, le);
    let pos = ifd0Offset + 2;
    function writeEntry(tag, type, count, val) {
      dv.setUint16(pos, tag, le);
      dv.setUint16(pos + 2, type, le);
      dv.setUint32(pos + 4, count, le);
      dv.setUint32(pos + 8, val, le);
      pos += 12;
    }
    writeEntry(0x010f, 2, makeRef.count, makeRef.offset);
    writeEntry(0x0110, 2, modelRef.count, modelRef.offset);
    writeEntry(0x0131, 2, swRef.count, swRef.offset);
    writeEntry(0x0132, 2, dtRef.count, dtRef.offset);
    writeEntry(0x8825, 4, 1, gpsIfdOffset);
    dv.setUint32(pos, 0, le); // Next IFD = 0

    // Write GPS IFD
    dv.setUint16(gpsIfdOffset, gpsEntries, le);
    pos = gpsIfdOffset + 2;
    // LatRef "N\0" inline (type 2, count 2)
    dv.setUint16(pos, 0x0001, le);
    dv.setUint16(pos + 2, 2, le);
    dv.setUint32(pos + 4, 2, le);
    u8[pos + 8] = 0x4e; u8[pos + 9] = 0x00; u8[pos + 10] = 0x00; u8[pos + 11] = 0x00;
    pos += 12;

    writeEntry(0x0002, 5, 3, latOffset);

    // LonRef "W\0" inline (type 2, count 2)
    dv.setUint16(pos, 0x0003, le);
    dv.setUint16(pos + 2, 2, le);
    dv.setUint32(pos + 4, 2, le);
    u8[pos + 8] = 0x57; u8[pos + 9] = 0x00; u8[pos + 10] = 0x00; u8[pos + 11] = 0x00;
    pos += 12;

    writeEntry(0x0004, 5, 3, lonOffset);
    dv.setUint32(pos, 0, le);

    const tiffBytes = u8.slice(tiffStart, dataCursor);
    const segLen = 2 + EXIF_HEADER.length + tiffBytes.length;
    const seg = new Uint8Array(2 + segLen);
    seg[0] = 0xff;
    seg[1] = 0xe1; // APP1
    seg[2] = (segLen >> 8) & 0xff;
    seg[3] = segLen & 0xff;
    seg.set(EXIF_HEADER, 4);
    seg.set(tiffBytes, 4 + EXIF_HEADER.length);
    return seg;
  }

  /**
   * Injects the sample APP1 EXIF/GPS segment into any JPEG right after SOI,
   * or creates a minimal valid synthetic JPEG with EXIF/GPS for testing.
   */
  function createSampleJpegWithExif(baseJpegBytes) {
    const app1 = buildSampleExifSegment();
    if (baseJpegBytes) {
      const src = toUint8Array(baseJpegBytes);
      if (src.length >= 4 && src[0] === 0xff && src[1] === 0xd8) {
        const out = new Uint8Array(src.length + app1.length);
        out.set(src.slice(0, 2), 0);
        out.set(app1, 2);
        out.set(src.slice(2), 2 + app1.length);
        return out;
      }
    }
    // Minimal synthetic JPEG: SOI + APP0 (JFIF) + APP1 (EXIF+GPS) + SOS + dummy data + EOI
    const soi = new Uint8Array([0xff, 0xd8]);
    const app0 = new Uint8Array([
      0xff, 0xe0, 0x00, 0x10,
      0x4a, 0x46, 0x49, 0x46, 0x00,
      0x01, 0x01, 0x00, 0x00, 0x01, 0x00, 0x01, 0x00, 0x00
    ]);
    const sosAndEoi = new Uint8Array([
      0xff, 0xda, 0x00, 0x08, 0x01, 0x01, 0x00, 0x00, 0x3f, 0x00,
      0x7f, 0xff, 0xd9
    ]);
    const total = soi.length + app0.length + app1.length + sosAndEoi.length;
    const out = new Uint8Array(total);
    let p = 0;
    out.set(soi, p); p += soi.length;
    out.set(app0, p); p += app0.length;
    out.set(app1, p); p += app1.length;
    out.set(sosAndEoi, p);
    return out;
  }

  return {
    parseJpegMetadata,
    stripJpegMetadata,
    buildSampleExifSegment,
    createSampleJpegWithExif
  };
});
