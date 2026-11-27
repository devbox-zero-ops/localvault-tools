/**
 * LocalVault Tools — Browser-Local Application Controller
 * Powers:
 *  1. Local PDF Studio (Merge, Split/Extract, Images to PDF) via pdf-lib
 *  2. Local Batch Image Converter & Compressor via HTML5 Canvas + JSZip
 *  3. Local 3D STL Mesh Analyzer & Binary Compressor via LocalVaultSTL
 */
(function () {
  "use strict";

  /* ------------------------------------------------------------------ */
  /* Utilities                                                          */
  /* ------------------------------------------------------------------ */
  function $(sel, scope) {
    return (scope || document).querySelector(sel);
  }

  function $$(sel, scope) {
    return Array.from((scope || document).querySelectorAll(sel));
  }

  function formatBytes(bytes) {
    if (!Number.isFinite(bytes) || bytes < 0) return "0 B";
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  }

  function downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }

  function setStatus(el, msg, type) {
    if (!el) return;
    if (!msg) {
      el.className = "status-msg";
      el.textContent = "";
      return;
    }
    el.className = `status-msg is-visible is-${type || "info"}`;
    el.textContent = msg;
  }

  function bindDropzone(zoneEl, inputEl, onFiles) {
    if (!zoneEl || !inputEl) return;
    ["dragenter", "dragover"].forEach((evt) => {
      zoneEl.addEventListener(evt, (e) => {
        e.preventDefault();
        zoneEl.classList.add("is-dragover");
      });
    });
    ["dragleave", "drop"].forEach((evt) => {
      zoneEl.addEventListener(evt, (e) => {
        e.preventDefault();
        zoneEl.classList.remove("is-dragover");
      });
    });
    zoneEl.addEventListener("drop", (e) => {
      const files = Array.from(e.dataTransfer?.files || []);
      if (files.length) onFiles(files);
    });
    inputEl.addEventListener("change", () => {
      const files = Array.from(inputEl.files || []);
      if (files.length) onFiles(files);
      inputEl.value = "";
    });
  }

  function stripExt(name) {
    return name.replace(/\.[^.]+$/, "");
  }

  /* ------------------------------------------------------------------ */
  /* Theme Toggle                                                       */
  /* ------------------------------------------------------------------ */
  function initTheme() {
    const saved = localStorage.getItem("lv_theme");
    const prefersLight =
      window.matchMedia && window.matchMedia("(prefers-color-scheme: light)").matches;
    const initial = saved || (prefersLight ? "light" : "dark");
    document.documentElement.setAttribute("data-theme", initial);

    const btn = $("#theme-toggle");
    if (!btn) return;
    const updateLabel = () => {
      const current = document.documentElement.getAttribute("data-theme");
      btn.textContent = current === "light" ? "Dark Mode" : "Light Mode";
    };
    updateLabel();
    btn.addEventListener("click", () => {
      const next =
        document.documentElement.getAttribute("data-theme") === "light" ? "dark" : "light";
      document.documentElement.setAttribute("data-theme", next);
      localStorage.setItem("lv_theme", next);
      updateLabel();
    });
  }

  /* ------------------------------------------------------------------ */
  /* Tabs & Subtabs                                                     */
  /* ------------------------------------------------------------------ */
  function initTabs() {
    const mainTabs = $$(".tool-tab[data-tab]");
    const mainPanels = $$(".tool-panel[data-panel]");
    const subTabs = $$(".subtab[data-subtab]");
    const subPanels = $$(".subpanel[data-subpanel]");

    function activateTab(tabId) {
      mainTabs.forEach((t) => {
        const active = t.getAttribute("data-tab") === tabId;
        t.classList.toggle("is-active", active);
        t.setAttribute("aria-selected", active ? "true" : "false");
      });
      mainPanels.forEach((p) => {
        p.classList.toggle("is-active", p.getAttribute("data-panel") === tabId);
      });
    }

    function activateSubtab(subId) {
      subTabs.forEach((t) => {
        const active = t.getAttribute("data-subtab") === subId;
        t.classList.toggle("is-active", active);
        t.setAttribute("aria-selected", active ? "true" : "false");
      });
      subPanels.forEach((p) => {
        p.classList.toggle("is-active", p.getAttribute("data-subpanel") === subId);
      });
    }

    mainTabs.forEach((t) => {
      t.addEventListener("click", () => activateTab(t.getAttribute("data-tab")));
    });

    subTabs.forEach((t) => {
      t.addEventListener("click", () => activateSubtab(t.getAttribute("data-subtab")));
    });

    const hashTab = window.location.hash.replace("#", "");
    const defaultTab = document.body.getAttribute("data-default-tab") || "pdf";
    const defaultSubtab = document.body.getAttribute("data-default-subtab") || "pdf-merge";

    if (["pdf", "image", "stl"].includes(hashTab)) {
      activateTab(hashTab);
    } else if (mainTabs.length) {
      activateTab(defaultTab);
    }
    if (subTabs.length) {
      activateSubtab(defaultSubtab);
    }
  }

  /* ------------------------------------------------------------------ */
  /* Tool 1: Local PDF Studio                                           */
  /* ------------------------------------------------------------------ */
  function initPdfStudio() {
    if (!$("#pdf-merge-zone")) return;

    // 1A: Merge PDFs
    const mergeFiles = [];
    const mergeListEl = $("#pdf-merge-list");
    const mergeStatus = $("#pdf-merge-status");
    const mergeBtn = $("#pdf-merge-btn");
    const mergeClearBtn = $("#pdf-merge-clear");

    function renderMergeList() {
      mergeListEl.innerHTML = "";
      mergeFiles.forEach((item, idx) => {
        const li = document.createElement("li");
        li.className = "file-item";
        li.innerHTML = `
          <div class="file-meta">
            <span class="file-name">${idx + 1}. ${escapeHtml(item.file.name)}</span>
            <span class="file-sub">${formatBytes(item.file.size)} · ${item.pageCount} page${item.pageCount === 1 ? "" : "s"}</span>
          </div>
          <div class="file-controls">
            <button type="button" class="btn btn-secondary btn-sm" data-act="up" ${idx === 0 ? "disabled" : ""}>Up</button>
            <button type="button" class="btn btn-secondary btn-sm" data-act="down" ${idx === mergeFiles.length - 1 ? "disabled" : ""}>Down</button>
            <button type="button" class="btn btn-danger btn-sm" data-act="remove">Remove</button>
          </div>
        `;
        li.querySelector('[data-act="up"]').addEventListener("click", () => {
          if (idx > 0) {
            [mergeFiles[idx - 1], mergeFiles[idx]] = [mergeFiles[idx], mergeFiles[idx - 1]];
            renderMergeList();
          }
        });
        li.querySelector('[data-act="down"]').addEventListener("click", () => {
          if (idx < mergeFiles.length - 1) {
            [mergeFiles[idx + 1], mergeFiles[idx]] = [mergeFiles[idx], mergeFiles[idx + 1]];
            renderMergeList();
          }
        });
        li.querySelector('[data-act="remove"]').addEventListener("click", () => {
          mergeFiles.splice(idx, 1);
          renderMergeList();
        });
        mergeListEl.appendChild(li);
      });
      mergeBtn.disabled = mergeFiles.length < 2;
      mergeClearBtn.disabled = mergeFiles.length === 0;
    }

    bindDropzone($("#pdf-merge-zone"), $("#pdf-merge-input"), async (files) => {
      if (!window.PDFLib) {
        setStatus(mergeStatus, "PDF engine failed to load. Check your connection to jsDelivr.", "error");
        return;
      }
      setStatus(mergeStatus, "Reading PDFs locally...", "info");
      for (const file of files) {
        if (!file.name.toLowerCase().endsWith(".pdf") && file.type !== "application/pdf") {
          continue;
        }
        try {
          const bytes = await file.arrayBuffer();
          const doc = await window.PDFLib.PDFDocument.load(bytes, { ignoreEncryption: true });
          mergeFiles.push({ file, bytes, pageCount: doc.getPageCount() });
        } catch (err) {
          setStatus(mergeStatus, `Could not read "${file.name}": ${err.message}`, "error");
        }
      }
      renderMergeList();
      if (mergeFiles.length > 0) {
        const totalPages = mergeFiles.reduce((s, f) => s + f.pageCount, 0);
        setStatus(mergeStatus, `Loaded ${mergeFiles.length} PDF(s), ${totalPages} total pages.`, "success");
      }
    });

    mergeClearBtn.addEventListener("click", () => {
      mergeFiles.length = 0;
      renderMergeList();
      setStatus(mergeStatus, "");
    });

    mergeBtn.addEventListener("click", async () => {
      if (mergeFiles.length < 2) return;
      mergeBtn.disabled = true;
      setStatus(mergeStatus, "Merging PDFs in your browser...", "info");
      try {
        const merged = await window.PDFLib.PDFDocument.create();
        for (const item of mergeFiles) {
          const src = await window.PDFLib.PDFDocument.load(item.bytes, { ignoreEncryption: true });
          const copied = await merged.copyPages(src, src.getPageIndices());
          copied.forEach((p) => merged.addPage(p));
        }
        const outBytes = await merged.save();
        downloadBlob(new Blob([outBytes], { type: "application/pdf" }), "merged-localvault.pdf");
        setStatus(
          mergeStatus,
          `Merged ${mergeFiles.length} PDFs (${formatBytes(outBytes.byteLength)}) — download started.`,
          "success"
        );
      } catch (err) {
        setStatus(mergeStatus, `Merge failed: ${err.message}`, "error");
      } finally {
        mergeBtn.disabled = mergeFiles.length < 2;
      }
    });

    // 1B: Split / Extract Page Ranges
    let splitFile = null;
    let splitBytes = null;
    let splitPageCount = 0;
    const splitInfo = $("#pdf-split-info");
    const splitRangeInput = $("#pdf-split-range");
    const splitBtn = $("#pdf-split-btn");
    const splitStatus = $("#pdf-split-status");

    function parsePageRanges(rangeText, maxPages) {
      const indices = [];
      const seen = new Set();
      const parts = rangeText
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      if (parts.length === 0) {
        throw new Error("Enter at least one page or range (for example: 1-3, 5).");
      }
      for (const part of parts) {
        if (/^\d+$/.test(part)) {
          const p = parseInt(part, 10);
          if (p < 1 || p > maxPages) {
            throw new Error(`Page ${p} is out of bounds (1–${maxPages}).`);
          }
          if (!seen.has(p - 1)) {
            seen.add(p - 1);
            indices.push(p - 1);
          }
        } else if (/^\d+\s*-\s*\d+$/.test(part)) {
          const [startStr, endStr] = part.split("-").map((s) => s.trim());
          const start = parseInt(startStr, 10);
          const end = parseInt(endStr, 10);
          if (start < 1 || end > maxPages || start > end) {
            throw new Error(`Invalid range "${part}" for a ${maxPages}-page PDF.`);
          }
          for (let p = start; p <= end; p++) {
            if (!seen.has(p - 1)) {
              seen.add(p - 1);
              indices.push(p - 1);
            }
          }
        } else {
          throw new Error(`Invalid syntax "${part}". Use formats like "1-3, 5".`);
        }
      }
      return indices;
    }

    bindDropzone($("#pdf-split-zone"), $("#pdf-split-input"), async (files) => {
      const file = files[0];
      if (!file) return;
      try {
        const bytes = await file.arrayBuffer();
        const doc = await window.PDFLib.PDFDocument.load(bytes, { ignoreEncryption: true });
        splitFile = file;
        splitBytes = bytes;
        splitPageCount = doc.getPageCount();
        splitInfo.textContent = `${file.name} (${formatBytes(file.size)}) — ${splitPageCount} pages`;
        splitRangeInput.value = splitPageCount > 1 ? `1-${Math.min(3, splitPageCount)}` : "1";
        splitBtn.disabled = false;
        setStatus(splitStatus, `Ready to extract pages from "${file.name}".`, "success");
      } catch (err) {
        setStatus(splitStatus, `Could not open PDF: ${err.message}`, "error");
      }
    });

    splitBtn.addEventListener("click", async () => {
      if (!splitBytes) return;
      try {
        const indices = parsePageRanges(splitRangeInput.value, splitPageCount);
        splitBtn.disabled = true;
        setStatus(splitStatus, `Extracting ${indices.length} page(s)...`, "info");
        const src = await window.PDFLib.PDFDocument.load(splitBytes, { ignoreEncryption: true });
        const out = await window.PDFLib.PDFDocument.create();
        const copied = await out.copyPages(src, indices);
        copied.forEach((p) => out.addPage(p));
        const outBytes = await out.save();
        downloadBlob(
          new Blob([outBytes], { type: "application/pdf" }),
          `${stripExt(splitFile.name)}-extracted.pdf`
        );
        setStatus(
          splitStatus,
          `Extracted ${indices.length} page(s) (${formatBytes(outBytes.byteLength)}) — download started.`,
          "success"
        );
      } catch (err) {
        setStatus(splitStatus, err.message, "error");
      } finally {
        splitBtn.disabled = !splitBytes;
      }
    });

    // 1C: Images to PDF
    const imgPdfFiles = [];
    const imgPdfList = $("#img-pdf-list");
    const imgPdfPageSize = $("#img-pdf-pagesize");
    const imgPdfBtn = $("#img-pdf-btn");
    const imgPdfClear = $("#img-pdf-clear");
    const imgPdfStatus = $("#img-pdf-status");

    function renderImgPdfList() {
      imgPdfList.innerHTML = "";
      imgPdfFiles.forEach((file, idx) => {
        const li = document.createElement("li");
        li.className = "file-item";
        li.innerHTML = `
          <div class="file-meta">
            <span class="file-name">${idx + 1}. ${escapeHtml(file.name)}</span>
            <span class="file-sub">${formatBytes(file.size)} · ${file.type || "image"}</span>
          </div>
          <div class="file-controls">
            <button type="button" class="btn btn-secondary btn-sm" data-act="up" ${idx === 0 ? "disabled" : ""}>Up</button>
            <button type="button" class="btn btn-secondary btn-sm" data-act="down" ${idx === imgPdfFiles.length - 1 ? "disabled" : ""}>Down</button>
            <button type="button" class="btn btn-danger btn-sm" data-act="remove">Remove</button>
          </div>
        `;
        li.querySelector('[data-act="up"]').addEventListener("click", () => {
          if (idx > 0) {
            [imgPdfFiles[idx - 1], imgPdfFiles[idx]] = [imgPdfFiles[idx], imgPdfFiles[idx - 1]];
            renderImgPdfList();
          }
        });
        li.querySelector('[data-act="down"]').addEventListener("click", () => {
          if (idx < imgPdfFiles.length - 1) {
            [imgPdfFiles[idx + 1], imgPdfFiles[idx]] = [imgPdfFiles[idx], imgPdfFiles[idx + 1]];
            renderImgPdfList();
          }
        });
        li.querySelector('[data-act="remove"]').addEventListener("click", () => {
          imgPdfFiles.splice(idx, 1);
          renderImgPdfList();
        });
        imgPdfList.appendChild(li);
      });
      imgPdfBtn.disabled = imgPdfFiles.length === 0;
      imgPdfClear.disabled = imgPdfFiles.length === 0;
    }

    bindDropzone($("#img-pdf-zone"), $("#img-pdf-input"), (files) => {
      const valid = files.filter((f) => /^image\/(jpeg|png|webp)$/i.test(f.type) || /\.(jpe?g|png|webp)$/i.test(f.name));
      imgPdfFiles.push(...valid);
      renderImgPdfList();
      if (valid.length) {
        setStatus(imgPdfStatus, `Queued ${imgPdfFiles.length} image(s) for PDF conversion.`, "success");
      }
    });

    imgPdfClear.addEventListener("click", () => {
      imgPdfFiles.length = 0;
      renderImgPdfList();
      setStatus(imgPdfStatus, "");
    });

    async function imageFileToPngBytes(file) {
      const bitmap = await createImageBitmap(file);
      const canvas = document.createElement("canvas");
      canvas.width = bitmap.width;
      canvas.height = bitmap.height;
      const ctx = canvas.getContext("2d");
      ctx.drawImage(bitmap, 0, 0);
      bitmap.close();
      const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
      return blob.arrayBuffer();
    }

    imgPdfBtn.addEventListener("click", async () => {
      if (!imgPdfFiles.length) return;
      imgPdfBtn.disabled = true;
      setStatus(imgPdfStatus, "Building PDF locally...", "info");
      try {
        const pdfDoc = await window.PDFLib.PDFDocument.create();
        const mode = imgPdfPageSize.value;

        for (const file of imgPdfFiles) {
          let embedded;
          const lower = file.name.toLowerCase();
          if (file.type === "image/jpeg" || lower.endsWith(".jpg") || lower.endsWith(".jpeg")) {
            embedded = await pdfDoc.embedJpg(await file.arrayBuffer());
          } else if (file.type === "image/png" || lower.endsWith(".png")) {
            embedded = await pdfDoc.embedPng(await file.arrayBuffer());
          } else {
            // Convert WebP (or other browser-decodable image) to PNG via Canvas
            embedded = await pdfDoc.embedPng(await imageFileToPngBytes(file));
          }

          if (mode === "fit") {
            const page = pdfDoc.addPage([embedded.width, embedded.height]);
            page.drawImage(embedded, { x: 0, y: 0, width: embedded.width, height: embedded.height });
          } else {
            const [pw, ph] = mode === "letter" ? [612, 792] : [595.28, 841.89]; // A4 default
            const margin = 28;
            const maxW = pw - margin * 2;
            const maxH = ph - margin * 2;
            const scale = Math.min(maxW / embedded.width, maxH / embedded.height, 1);
            const drawW = embedded.width * scale;
            const drawH = embedded.height * scale;
            const page = pdfDoc.addPage([pw, ph]);
            page.drawImage(embedded, {
              x: (pw - drawW) / 2,
              y: (ph - drawH) / 2,
              width: drawW,
              height: drawH
            });
          }
        }

        const outBytes = await pdfDoc.save();
        downloadBlob(new Blob([outBytes], { type: "application/pdf" }), "images-localvault.pdf");
        setStatus(
          imgPdfStatus,
          `Created ${imgPdfFiles.length}-page PDF (${formatBytes(outBytes.byteLength)}) — download started.`,
          "success"
        );
      } catch (err) {
        setStatus(imgPdfStatus, `Conversion failed: ${err.message}`, "error");
      } finally {
        imgPdfBtn.disabled = imgPdfFiles.length === 0;
      }
    });
  }

  /* ------------------------------------------------------------------ */
  /* Tool 2: Local Batch Image Converter & Compressor                   */
  /* ------------------------------------------------------------------ */
  function initImageCompressor() {
    if (!$("#img-comp-zone")) return;

    const queue = [];
    const results = [];
    const formatSel = $("#img-comp-format");
    const qualityRange = $("#img-comp-quality");
    const qualityVal = $("#img-comp-quality-val");
    const maxWidthInput = $("#img-comp-maxwidth");
    const runBtn = $("#img-comp-run");
    const zipBtn = $("#img-comp-zip");
    const clearBtn = $("#img-comp-clear");
    const listEl = $("#img-comp-list");
    const statusEl = $("#img-comp-status");

    qualityRange.addEventListener("input", () => {
      qualityVal.textContent = `${qualityRange.value}%`;
    });

    function renderList() {
      listEl.innerHTML = "";
      const items = results.length ? results : queue.map((f) => ({ file: f }));
      items.forEach((item, idx) => {
        const li = document.createElement("li");
        li.className = "file-item";
        if (item.outBlob) {
          const diff = item.file.size - item.outBlob.size;
          const pct = item.file.size > 0 ? ((diff / item.file.size) * 100).toFixed(1) : "0.0";
          const savedLabel = diff >= 0 ? `-${pct}%` : `+${Math.abs(Number(pct)).toFixed(1)}%`;
          li.innerHTML = `
            <div class="file-meta">
              <span class="file-name">${escapeHtml(item.outName)}</span>
              <span class="file-sub">${formatBytes(item.file.size)} → ${formatBytes(item.outBlob.size)} (${item.width}×${item.height})</span>
            </div>
            <div class="file-controls">
              <span class="badge ${diff >= 0 ? "badge-success" : "badge-info"}">${savedLabel}</span>
              <button type="button" class="btn btn-secondary btn-sm" data-dl="${idx}">Download</button>
            </div>
          `;
          li.querySelector("[data-dl]").addEventListener("click", () => {
            downloadBlob(item.outBlob, item.outName);
          });
        } else {
          li.innerHTML = `
            <div class="file-meta">
              <span class="file-name">${escapeHtml(item.file.name)}</span>
              <span class="file-sub">${formatBytes(item.file.size)} · queued</span>
            </div>
            <div class="file-controls">
              <button type="button" class="btn btn-danger btn-sm" data-rm="${idx}">Remove</button>
            </div>
          `;
          li.querySelector("[data-rm]").addEventListener("click", () => {
            queue.splice(idx, 1);
            renderList();
          });
        }
        listEl.appendChild(li);
      });
      runBtn.disabled = queue.length === 0;
      clearBtn.disabled = queue.length === 0;
      zipBtn.disabled = results.length === 0;
    }

    bindDropzone($("#img-comp-zone"), $("#img-comp-input"), (files) => {
      const valid = files.filter((f) => f.type.startsWith("image/") || /\.(png|jpe?g|webp)$/i.test(f.name));
      if (!valid.length) return;
      queue.push(...valid);
      results.length = 0;
      renderList();
      setStatus(statusEl, `Loaded ${queue.length} image(s). Choose format & quality, then click Convert All.`, "info");
    });

    clearBtn.addEventListener("click", () => {
      queue.length = 0;
      results.length = 0;
      renderList();
      setStatus(statusEl, "");
    });

    async function convertOne(file, mime, quality, maxWidth) {
      const bitmap = await createImageBitmap(file);
      let targetW = bitmap.width;
      let targetH = bitmap.height;
      if (maxWidth > 0 && targetW > maxWidth) {
        const ratio = maxWidth / targetW;
        targetW = Math.round(maxWidth);
        targetH = Math.max(1, Math.round(targetH * ratio));
      }

      const canvas = document.createElement("canvas");
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext("2d");
      if (mime === "image/jpeg") {
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, targetW, targetH);
      }
      ctx.drawImage(bitmap, 0, 0, targetW, targetH);
      bitmap.close();

      const outBlob = await new Promise((resolve, reject) => {
        canvas.toBlob(
          (b) => (b ? resolve(b) : reject(new Error("Canvas encoding failed"))),
          mime,
          mime === "image/png" ? undefined : quality
        );
      });

      const ext = mime === "image/webp" ? "webp" : mime === "image/jpeg" ? "jpg" : "png";
      return {
        file,
        outBlob,
        outName: `${stripExt(file.name)}.${ext}`,
        width: targetW,
        height: targetH
      };
    }

    runBtn.addEventListener("click", async () => {
      if (!queue.length) return;
      runBtn.disabled = true;
      results.length = 0;
      const mime = formatSel.value;
      const quality = Number(qualityRange.value) / 100;
      const maxWidth = parseInt(maxWidthInput.value, 10) || 0;

      setStatus(statusEl, `Converting ${queue.length} image(s) locally...`, "info");
      try {
        let totalIn = 0;
        let totalOut = 0;
        for (const file of queue) {
          const res = await convertOne(file, mime, quality, maxWidth);
          results.push(res);
          totalIn += file.size;
          totalOut += res.outBlob.size;
        }
        renderList();
        const saved = totalIn - totalOut;
        const pct = totalIn > 0 ? ((saved / totalIn) * 100).toFixed(1) : "0.0";
        setStatus(
          statusEl,
          `Converted ${results.length} image(s): ${formatBytes(totalIn)} → ${formatBytes(totalOut)} (${saved >= 0 ? `saved ${pct}%` : `+${Math.abs(Number(pct)).toFixed(1)}%`}).`,
          "success"
        );
      } catch (err) {
        setStatus(statusEl, `Conversion error: ${err.message}`, "error");
      } finally {
        runBtn.disabled = queue.length === 0;
      }
    });

    zipBtn.addEventListener("click", async () => {
      if (!results.length) return;
      if (!window.JSZip) {
        setStatus(statusEl, "JSZip failed to load. Download files individually instead.", "error");
        return;
      }
      zipBtn.disabled = true;
      try {
        const zip = new window.JSZip();
        const usedNames = new Set();
        for (const item of results) {
          let name = item.outName;
          let counter = 1;
          while (usedNames.has(name)) {
            const parts = item.outName.split(".");
            const ext = parts.pop();
            name = `${parts.join(".")}-${counter++}.${ext}`;
          }
          usedNames.add(name);
          zip.file(name, item.outBlob);
        }
        const zipBlob = await zip.generateAsync({ type: "blob" });
        downloadBlob(zipBlob, "localvault-images.zip");
        setStatus(statusEl, `Packaged ${results.length} image(s) into ZIP (${formatBytes(zipBlob.size)}).`, "success");
      } catch (err) {
        setStatus(statusEl, `ZIP creation failed: ${err.message}`, "error");
      } finally {
        zipBtn.disabled = results.length === 0;
      }
    });
  }

  /* ------------------------------------------------------------------ */
  /* Tool 3: Local 3D STL Mesh Analyzer & Binary Compressor             */
  /* ------------------------------------------------------------------ */
  function initStlTool() {
    if (!$("#stl-zone") || !window.LocalVaultSTL) return;

    const STL = window.LocalVaultSTL;
    let currentParsed = null;
    let currentAnalysis = null;
    let currentFilename = "model.stl";

    const statusEl = $("#stl-status");
    const resultsWrap = $("#stl-results");
    const matSel = $("#stl-material");
    const infillInput = $("#stl-infill");
    const priceInput = $("#stl-price");
    const compressBtn = $("#stl-compress-btn");
    const sampleBtn = $("#stl-sample-btn");

    function updateEstimate() {
      if (!currentAnalysis) return;
      const matKey = matSel.value;
      const infill = parseFloat(infillInput.value);
      const price = parseFloat(priceInput.value);
      const est = STL.estimatePrint(currentAnalysis.volumeCm3, matKey, {
        infillPct: Number.isFinite(infill) ? infill : 20,
        pricePerKg: Number.isFinite(price) ? price : undefined
      });
      $("#stl-val-weight").textContent = `${est.estimatedWeightGrams.toFixed(2)} g`;
      $("#stl-val-solid-weight").textContent = `${est.solidWeightGrams.toFixed(2)} g solid`;
      $("#stl-val-cost").textContent = `$${est.estimatedCostUsd.toFixed(2)}`;
    }

    matSel.addEventListener("change", () => {
      const mat = STL.MATERIALS[matSel.value];
      if (mat) {
        priceInput.value = String(mat.defaultPricePerKg);
        if (mat.type === "sla") infillInput.value = "100";
      }
      updateEstimate();
    });
    infillInput.addEventListener("input", updateEstimate);
    priceInput.addEventListener("input", updateEstimate);

    function loadBuffer(buffer, filename) {
      try {
        const parsed = STL.parseSTL(buffer);
        const analysis = STL.analyzeMesh(parsed);
        currentParsed = parsed;
        currentAnalysis = analysis;
        currentFilename = filename || "model.stl";

        const binarySize = 84 + analysis.triangleCount * 50;
        const savingsPct =
          analysis.byteLength > 0
            ? (((analysis.byteLength - binarySize) / analysis.byteLength) * 100).toFixed(1)
            : "0.0";

        $("#stl-val-format").textContent =
          `${analysis.format.toUpperCase()} (${formatBytes(analysis.byteLength)})`;
        $("#stl-val-triangles").textContent = analysis.triangleCount.toLocaleString();
        $("#stl-val-bbox").textContent =
          `${analysis.bounds.size.x.toFixed(2)} × ${analysis.bounds.size.y.toFixed(2)} × ${analysis.bounds.size.z.toFixed(2)} mm`;
        $("#stl-val-volume").textContent = `${analysis.volumeCm3.toFixed(2)} cm³`;
        $("#stl-val-area").textContent = `${analysis.surfaceAreaCm2.toFixed(2)} cm²`;
        $("#stl-val-binsize").textContent =
          analysis.format === "ascii"
            ? `${formatBytes(binarySize)} (-${savingsPct}%)`
            : `${formatBytes(binarySize)} (already binary)`;

        resultsWrap.style.display = "block";
        compressBtn.disabled = false;
        updateEstimate();
        setStatus(
          statusEl,
          `Analyzed "${currentFilename}" — ${analysis.triangleCount.toLocaleString()} triangles, ${analysis.volumeCm3.toFixed(2)} cm³.`,
          "success"
        );
      } catch (err) {
        setStatus(statusEl, `Failed to parse STL: ${err.message}`, "error");
      }
    }

    bindDropzone($("#stl-zone"), $("#stl-input"), async (files) => {
      const file = files[0];
      if (!file) return;
      setStatus(statusEl, `Parsing "${file.name}" locally...`, "info");
      const buffer = await file.arrayBuffer();
      loadBuffer(buffer, file.name);
    });

    if (sampleBtn) {
      sampleBtn.addEventListener("click", () => {
        const ascii = STL.createSampleCubeAsciiSTL(10);
        const bytes = new TextEncoder().encode(ascii);
        loadBuffer(bytes.buffer, "sample-10mm-cube-ascii.stl");
      });
    }

    compressBtn.addEventListener("click", () => {
      if (!currentParsed) return;
      const binaryBytes = STL.writeBinarySTL(
        currentParsed,
        `LocalVault Binary STL - ${stripExt(currentFilename)}`
      );
      const outName = `${stripExt(currentFilename)}-binary.stl`;
      downloadBlob(new Blob([binaryBytes], { type: "application/octet-stream" }), outName);
      const saved = currentAnalysis.byteLength - binaryBytes.byteLength;
      const pct =
        currentAnalysis.byteLength > 0
          ? ((saved / currentAnalysis.byteLength) * 100).toFixed(1)
          : "0.0";
      setStatus(
        statusEl,
        `Exported "${outName}" (${formatBytes(binaryBytes.byteLength)}${saved > 0 ? `, ${pct}% smaller` : ""}).`,
        "success"
      );
    });
  }

  function escapeHtml(str) {
    return String(str).replace(/[&<>"']/g, (ch) => {
      switch (ch) {
        case "&": return "&amp;";
        case "<": return "&lt;";
        case ">": return "&gt;";
        case '"': return "&quot;";
        default: return "&#39;";
      }
    });
  }

  document.addEventListener("DOMContentLoaded", () => {
    initTheme();
    initTabs();
    initPdfStudio();
    initImageCompressor();
    initStlTool();
  });
})();
