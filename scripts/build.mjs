import { cp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { gzipSync } from 'node:zlib';
import { transform } from 'esbuild';
import { minify as minifyHtml } from 'html-minifier-terser';

const DIST = 'dist';
const STATIC_FILES = ['CNAME', 'favicon.png', 'robots.txt', 'sitemap.xml'];

async function build() {
  await rm(DIST, { recursive: true, force: true });
  await mkdir(DIST, { recursive: true });

  const [rawHtml, rawReset, rawStyle, rawJs] = await Promise.all([
    readFile('index.html', 'utf8'),
    readFile('reset.css', 'utf8'),
    readFile('style.css', 'utf8'),
    readFile('main.js', 'utf8')
  ]);

  const rawTotalBytes = Buffer.byteLength(rawHtml + rawReset + rawStyle + rawJs);

  // 1. Combine & minify CSS (strips all comments, optimizes values & whitespace)
  const cssResult = await transform(`${rawReset}\n${rawStyle}`, {
    loader: 'css',
    minify: true,
    legalComments: 'none',
    target: ['chrome100', 'safari15', 'firefox100']
  });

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
    () => `<style>${cssResult.code.trim()}</style>`
  );
  html = html.replace(
    /<script src="main\.js" defer><\/script>/i,
    () => `<script>${jsResult.code.trim()}</script>`
  );

  // 6. Minify HTML & inline SVGs
  const finalHtml = await minifyHtml(html, {
    collapseWhitespace: true,
    conservativeCollapse: false,
    removeComments: true,
    removeRedundantAttributes: true,
    removeEmptyAttributes: true,
    removeScriptTypeAttributes: true,
    removeStyleLinkTypeAttributes: true,
    useShortDoctype: true,
    collapseBooleanAttributes: true,
    decodeEntities: true,
    minifyCSS: false,
    minifyJS: false
  });

  await writeFile(`${DIST}/index.html`, finalHtml, 'utf8');

  // 7. Copy static site files
  await Promise.all(
    STATIC_FILES.map((file) => cp(file, `${DIST}/${file}`))
  );

  const outBytes = Buffer.byteLength(finalHtml);
  const gzipBytes = gzipSync(finalHtml, { level: 9 }).length;
  const savedPct = (((rawTotalBytes - outBytes) / rawTotalBytes) * 100).toFixed(1);

  console.log(`Built ${DIST}/index.html`);
  console.log(`  Source (HTML+CSS+JS): ${(rawTotalBytes / 1024).toFixed(2)} KB`);
  console.log(`  Minified single-file: ${(outBytes / 1024).toFixed(2)} KB (-${savedPct}%)`);
  console.log(`  Gzipped over wire:    ${(gzipBytes / 1024).toFixed(2)} KB`);
}

build().catch((err) => {
  console.error(err);
  process.exit(1);
});
