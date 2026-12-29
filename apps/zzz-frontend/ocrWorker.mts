import { resolve } from 'node:path'
import { normalizePath } from 'vite'
import type { Target } from 'vite-plugin-static-copy'

// Tesseract.js 7's generic BMP adapter expands even monochrome inputs to
// RGBA with bmp-js, then re-encodes them as 24-bit BMPs. Keep its browser
// worker and model cache, but let Leptonica read our uncompressed BMPs directly.
export const ocrWorker: Target = {
  src: normalizePath(
    resolve(
      import.meta.dirname,
      '../../node_modules/tesseract.js/src/worker-script/browser/index.js'
    )
  ),
  dest: 'ocr',
  rename: { stripBase: true, name: 'worker.min.js' },
  async transform(_source, filename) {
    const { build } = await import('esbuild')
    const { outputFiles } = await build({
      entryPoints: [filename],
      bundle: true,
      minify: true,
      write: false,
      banner: {
        js: '/*! Tesseract.js (Apache 2.0, see LICENSE.txt), adapted for 1-bit scanner BMPs. */',
      },
      // zlibjs only needs a byte array for the inflated language model.
      define: { global: 'self', Buffer: 'Uint8Array' },
      plugins: [
        {
          name: 'disc-scanner-bmp',
          setup(builder) {
            builder.onResolve({ filter: /^\.\/utils\/setImage$/ }, () => ({
              path: resolve(import.meta.dirname, 'ocrSetImage.cjs'),
            }))
          },
        },
      ],
    })
    return outputFiles[0].text
  },
}
