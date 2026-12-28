import {
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { createHash } from 'node:crypto'
import { join, relative } from 'node:path'

const srcDir = process.argv[2] || 'dist'
const outDir = process.argv[3] || join('native', 'android', 'app', 'src', 'main', 'assets', 'www')

if (!existsSync(join(srcDir, 'index.html'))) {
  throw Error(`Missing ${srcDir}/index.html. Run "npm run build" before bundling Android assets.`)
}

rmSync(outDir, { recursive: true, force: true })
mkdirSync(outDir, { recursive: true })

const excluded = (rel) =>
  rel === 'sw.js' ||
  rel === '_headers' ||
  rel.startsWith('android/') ||
  rel.startsWith('.well-known/')

const entries = readdirSync(srcDir, { recursive: true, withFileTypes: true })
  .filter((d) => d.isFile())
  .map((d) => relative(srcDir, join(d.parentPath, d.name)).replaceAll('\\', '/'))
  .filter((rel) => !excluded(rel))
  .sort()

const hash = createHash('sha256')
for (const rel of entries) {
  const from = join(srcDir, rel)
  const to = join(outDir, rel)
  cpSync(from, to, { force: true })
  hash.update(rel).update(readFileSync(from))
}

const pkg = JSON.parse(readFileSync('package.json', 'utf8'))
writeFileSync(
  join(outDir, 'android-bundle.json'),
  JSON.stringify(
    {
      version: pkg.version,
      files: entries.length,
      sha256: hash.digest('hex').slice(0, 16),
    },
    null,
    2,
  ) + '\n',
)

console.log(`Bundled ${entries.length} offline web assets into ${outDir}`)
