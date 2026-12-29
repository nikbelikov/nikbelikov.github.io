import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { brotliCompressSync, gzipSync } from 'node:zlib';
import { transform } from 'esbuild';
import minifyHtml from '@minify-html/node';

const DIST = 'dist';
const FONT_FILE = 'fonts/averia-serif-libre-700.woff2';
const STATIC_FILES = [
  'CNAME',
  'favicon.svg',
  'favicon.png',
  'apple-touch-icon.png',
  'og-image.png',
  'robots.txt',
  'sitemap.xml',
  'sounds'
];

async function build() {
  await rm(DIST, { recursive: true, force: true });
  await mkdir(DIST, { recursive: true });

  const [rawHtml, rawReset, rawStyle, rawJs, rawFont] = await Promise.all([
    readFile('index.html', 'utf8'),
    readFile('reset.css', 'utf8'),
    readFile('style.css', 'utf8'),
    readFile('main.js', 'utf8'),
    readFile(FONT_FILE)
  ]);

  const rawTotalBytes = Buffer.byteLength(rawHtml + rawReset + rawStyle + rawJs) + rawFont.length;
  const fontDataUri = `data:font/woff2;base64,${rawFont.toString('base64')}`;

  // 1. Combine & minify CSS (strips all comments, optimizes values & whitespace)
  const cssResult = await transform(`${rawReset}\n${rawStyle}`, {
    loader: 'css',
    minify: true,
    legalComments: 'none',
    target: ['chrome100', 'safari15', 'firefox100']
  });
  const inlinedCss = cssResult.code
    .trim()
    .replace(/url\(["']?fonts\/averia-serif-libre-700\.woff2["']?\)/g, () => `url(${fontDataUri})`);

  // 2. Minify main.js (strips comments, mangles locals, compacts syntax)
  const jsResult = await transform(rawJs, {
    loader: 'js',
    minify: true,
    legalComments: 'none',
    target: 'es2020'
  });

  // 3. Minify inline <head> boot script
  let html = rawHtml;
  const bootScriptRe = /<script>([\s\S]*?)<\/script>/;
  const bootMatch = html.match(bootScriptRe);
  if (bootMatch) {
    const bootMin = await transform(bootMatch[1], {
      loader: 'js',
      minify: true,
      legalComments: 'none',
      target: 'es2018'
    });
    html = html.replace(bootScriptRe, () => `<script>${bootMin.code.trim()}</script>`);
  }

  // 4. Minify JSON-LD structured data
  const jsonLdRe = /<script type="application\/ld\+json">([\s\S]*?)<\/script>/;
  const jsonLdMatch = html.match(jsonLdRe);
  if (jsonLdMatch) {
    const compactJson = JSON.stringify(JSON.parse(jsonLdMatch[1]));
    html = html.replace(
      jsonLdRe,
      () => `<script type="application/ld+json">${compactJson}</script>`
    );
  }

  // 5. Inline combined minified CSS & JS for a single zero-waterfall HTML payload
  html = html.replace(/\s*<link rel="stylesheet" href="reset\.css">\s*/i, '\n');
  html = html.replace(
    /<link rel="stylesheet" href="style\.css">/i,
    () => `<style>${inlinedCss}</style>`
  );
  html = html.replace(
    /<script src="main\.js" defer><\/script>/i,
    () => `<script>${jsResult.code.trim()}</script>`
  );

  // 6. Minify HTML & inline SVGs with Rust @minify-html/node
  const finalHtml = minifyHtml.minify(Buffer.from(html, 'utf8'), {
    keep_closing_tags: true,
    keep_html_and_head_opening_tags: true,
    keep_comments: false,
    minify_css: false,
    minify_js: false
  });

  await writeFile(`${DIST}/index.html`, finalHtml);

  // 7. Copy static site files & audio sprites
  await Promise.all(
    STATIC_FILES.map((file) => cp(file, `${DIST}/${file}`, { recursive: true }))
  );

  const outBytes = finalHtml.length;
  const gzipBytes = gzipSync(finalHtml, { level: 9 }).length;
  const brotliBytes = brotliCompressSync(finalHtml).length;
  const savedPct = (((rawTotalBytes - outBytes) / rawTotalBytes) * 100).toFixed(1);

  console.log(`Built ${DIST}/index.html`);
  console.log(`  Source (HTML+CSS+JS+WOFF2): ${(rawTotalBytes / 1024).toFixed(2)} KB`);
  console.log(`  Minified single-file: ${(outBytes / 1024).toFixed(2)} KB (-${savedPct}%)`);
  console.log(`  Gzip: ${(gzipBytes / 1024).toFixed(2)} KB · Brotli: ${(brotliBytes / 1024).toFixed(2)} KB`);
}

build().catch((err) => {
  console.error(err);
  process.exit(1);
});
