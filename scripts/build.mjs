import { copyFileSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { dirname, join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { deflateRawSync } from 'node:zlib'

const __dirname = dirname(fileURLToPath(import.meta.url))
const root = resolve(__dirname, '..')
const distDir = join(root, 'dist')
const bundleDir = join(distDir, 'bundle')

const req = createRequire(import.meta.url)
let esbuild
try {
  esbuild = req('esbuild')
} catch {
  // Reuse sibling OpenSkyLight's esbuild when standalone node_modules isn't installed
  esbuild = req(resolve(root, '../OpenSkyLight/node_modules/esbuild'))
}

function hostReactPlugin(sdkGlobal) {
  return {
    name: 'host-react-shim',
    setup(build) {
      build.onResolve({ filter: /^react$/ }, () => ({ path: 'react', namespace: 'host-sdk' }))
      build.onResolve({ filter: /^react\/jsx-runtime$/ }, () => ({
        path: 'react/jsx-runtime',
        namespace: 'host-sdk'
      }))
      build.onLoad({ filter: /^react$/, namespace: 'host-sdk' }, () => ({
        contents: `module.exports = window.${sdkGlobal}.React;`,
        loader: 'js'
      }))
      build.onLoad({ filter: /^react\/jsx-runtime$/, namespace: 'host-sdk' }, () => ({
        contents: `module.exports = window.${sdkGlobal}.jsxRuntime;`,
        loader: 'js'
      }))
    }
  }
}

function crc32(buf) {
  let c = 0xffffffff
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i]
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1))
  }
  return (c ^ 0xffffffff) >>> 0
}

function createZipBuffer(dirPath, rootFolderName) {
  const files = []
  function walk(cur) {
    for (const entry of readdirSync(cur)) {
      const full = join(cur, entry)
      if (statSync(full).isDirectory()) walk(full)
      else files.push(full)
    }
  }
  walk(dirPath)

  const localParts = []
  const centralParts = []
  let offset = 0

  for (const full of files) {
    const rel = relative(dirPath, full).replace(/\\/g, '/')
    const zipName = rootFolderName ? `${rootFolderName}/${rel}` : rel
    const raw = readFileSync(full)
    const comp = deflateRawSync(raw)
    const crc = crc32(raw)
    const nameBuf = Buffer.from(zipName, 'utf8')

    const lfh = Buffer.alloc(30)
    lfh.writeUInt32LE(0x04034b50, 0)
    lfh.writeUInt16LE(20, 4)
    lfh.writeUInt16LE(8, 8)
    lfh.writeUInt32LE(crc, 14)
    lfh.writeUInt32LE(comp.length, 18)
    lfh.writeUInt32LE(raw.length, 22)
    lfh.writeUInt16LE(nameBuf.length, 26)
    localParts.push(lfh, nameBuf, comp)

    const cdh = Buffer.alloc(46)
    cdh.writeUInt32LE(0x02014b50, 0)
    cdh.writeUInt16LE(20, 4)
    cdh.writeUInt16LE(20, 6)
    cdh.writeUInt16LE(8, 10)
    cdh.writeUInt32LE(crc, 16)
    cdh.writeUInt32LE(comp.length, 20)
    cdh.writeUInt32LE(raw.length, 24)
    cdh.writeUInt16LE(nameBuf.length, 28)
    cdh.writeUInt32LE(offset, 42)
    centralParts.push(cdh, nameBuf)

    offset += lfh.length + nameBuf.length + comp.length
  }

  const cdBuf = Buffer.concat(centralParts)
  const eocd = Buffer.alloc(22)
  eocd.writeUInt32LE(0x06054b50, 0)
  eocd.writeUInt16LE(files.length, 8)
  eocd.writeUInt16LE(files.length, 10)
  eocd.writeUInt32LE(cdBuf.length, 12)
  eocd.writeUInt32LE(offset, 16)

  return Buffer.concat([...localParts, cdBuf, eocd])
}

rmSync(distDir, { recursive: true, force: true })
mkdirSync(bundleDir, { recursive: true })

await esbuild.build({
  entryPoints: [join(root, 'src/main.ts')],
  outfile: join(bundleDir, 'main.js'),
  bundle: true,
  platform: 'node',
  format: 'cjs',
  target: 'node20',
  nodePaths: [resolve(root, '../OpenSkyLight/node_modules')],
  minify: false
})

await esbuild.build({
  entryPoints: [join(root, 'src/renderer.tsx')],
  outfile: join(bundleDir, 'renderer.js'),
  bundle: true,
  platform: 'browser',
  format: 'iife',
  jsx: 'automatic',
  target: 'es2022',
  plugins: [hostReactPlugin('__OSL_SDK__')]
})

await esbuild.build({
  entryPoints: [join(root, 'src/companion.tsx')],
  outfile: join(bundleDir, 'companion.js'),
  bundle: true,
  platform: 'browser',
  format: 'iife',
  jsx: 'automatic',
  target: 'es2022',
  plugins: [hostReactPlugin('__OSL_COMPANION_SDK__')]
})

copyFileSync(join(root, 'manifest.json'), join(bundleDir, 'manifest.json'))
copyFileSync(join(root, 'src/style.css'), join(bundleDir, 'style.css'))

const zipBuf = createZipBuffer(bundleDir, 'family-hub')
writeFileSync(join(distDir, 'family-hub.zip'), zipBuf)
console.log(
  `Built extension bundle in ${bundleDir} and packaged ${join(distDir, 'family-hub.zip')} (${zipBuf.length} bytes)`
)
