# LocalVault Tools

Fast, 100% browser-local file utilities with zero file uploads and zero server cost. Built as a static site ready for **GitHub Pages** (`/docs`) and **Cloudflare Pages**.

## Included Tools

1. **Local PDF Studio** (`pdf-lib`)
   - Merge multiple PDFs with drag-and-drop and Up/Down page-order controls
   - Split / extract custom page ranges (e.g. `1-3, 5, 8-10`) into a new PDF
   - Convert multiple JPG, PNG, and WebP images into a single PDF (Fit / A4 / US Letter)
2. **Local Batch Image Converter & Compressor** (HTML5 Canvas + `JSZip`)
   - Batch convert PNG, JPG, and WebP to WebP, JPEG, or PNG
   - Quality slider (10–100%) and optional max-width proportional resize
   - Exact before/after size & percentage saved per image + one-click ZIP export
3. **Local 3D STL Mesh Analyzer & Binary Compressor** (Pure JS, zero external dependencies)
   - Parses both ASCII and Binary `.stl` files locally
   - Computes exact triangle count, bounding box (`X × Y × Z mm`), signed-tetrahedron mesh volume (`cm³`), and surface area (`cm²`)
   - Estimates 3D-print weight & material cost for PLA, PETG, ABS, and Standard Resin
   - One-click ASCII STL to compact Binary STL converter (typically 70–80% smaller)

## Project Structure

```text
localvault-tools/
├── docs/
│   ├── index.html                    # Unified multi-tool hub
│   ├── merge-pdf-offline.html        # SEO landing page (PDF Merge & Split)
│   ├── images-to-pdf-private.html    # SEO landing page (Images to PDF)
│   ├── batch-image-compressor.html   # SEO landing page (Batch Image Compressor)
│   ├── stl-analyzer-compressor.html  # SEO landing page (3D STL Analyzer & Compressor)
│   ├── privacy.html                  # Privacy Policy
│   ├── terms.html                    # Terms of Service
│   ├── styles.css                    # Shared light/dark responsive theme
│   ├── stl-engine.js                 # Zero-dependency STL parser, analyzer & binary writer
│   ├── app.js                        # Client-side controller for all 3 tools
│   ├── ads-config.js                 # Optional non-intrusive ad-slot loader
│   ├── sitemap.xml
│   ├── robots.txt
│   └── _headers                      # Cloudflare Pages security & cache headers
├── verify.mjs                        # Automated HTML, JSON-LD & STL math verification
├── LICENSE                           # MIT License
└── README.md
```

## Deploy

### GitHub Pages
1. Push this repository to GitHub.
2. Open **Settings → Pages → Build and deployment**.
3. Set **Source** to **Deploy from a branch**, select `main` and `/docs`.

### Cloudflare Pages
1. Connect the repository in Cloudflare Pages.
2. Set **Build command** to empty and **Build output directory** to `docs`.
3. `docs/_headers` is applied automatically.

### Optional Monetization
Edit `docs/ads-config.js` to set `enabled: true` and provide your ad network script URL and slot HTML for `top-banner`, `mid-native`, and `footer-banner`. When `enabled` is `false`, all ad containers remain collapsed and no ad scripts are loaded.

## Verification

Run the built-in Node verification script (Node 18+):

```bash
node verify.mjs
```
