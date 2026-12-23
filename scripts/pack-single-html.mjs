import fs from 'node:fs';
import path from 'node:path';
import { build } from 'vite';

// 打包一个零依赖、无 ESM 跨域限制、Windows/Mac 双击即可离线打开的单个 HTML 文件
const rootDir = path.resolve(import.meta.dirname, '..');
const outDir = path.join(rootDir, 'dist-single');

await build({
  root: rootDir,
  base: './',
  build: {
    outDir,
    emptyOutDir: true,
    cssCodeSplit: false,
    assetsInlineLimit: 100_000_000,
    lib: {
      entry: path.join(rootDir, 'src/main.js'),
      name: 'AuroraCrystalTree',
      formats: ['iife'],
      fileName: () => 'bundle.iife.js',
    },
    rollupOptions: {
      output: {
        inlineDynamicImports: true,
      },
    },
  },
});

const htmlSrc = fs.readFileSync(path.join(rootDir, 'index.html'), 'utf-8');
const jsCode = fs.readFileSync(path.join(outDir, 'bundle.iife.js'), 'utf-8');
const cssFile = fs.readdirSync(outDir).find((f) => f.endsWith('.css'));
const cssCode = cssFile ? fs.readFileSync(path.join(outDir, cssFile), 'utf-8') : '';

const safeJsCode = jsCode.replace(/<\/script/gi, '<\\/script');

// 移除离线可能阻塞加载的外链字体标签，替换为内联样式和普通 IIFE 脚本
const packedHtml = htmlSrc
  .replace(/<link[^>]*fonts\.(googleapis|gstatic)\.com[^>]*>\s*/g, '')
  .replace('</head>', () => `  <style>\n${cssCode}\n  </style>\n  </head>`)
  .replace(
    /<script type="module" src="\/src\/main\.js"><\/script>/,
    () => `<script>\n${safeJsCode}\n</script>`
  );

const targetPath = path.join(rootDir, '极光冰晶圣诞树-For田向聪.html');
fs.writeFileSync(targetPath, packedHtml, 'utf-8');
fs.rmSync(outDir, { recursive: true, force: true });

const kb = (Buffer.byteLength(packedHtml, 'utf-8') / 1024).toFixed(1);
console.log(`Packed standalone HTML: ${targetPath} (${kb} KB)`);
