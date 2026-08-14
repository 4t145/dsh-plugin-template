#!/usr/bin/env node
/**
 * End-to-end test for @4t145/create-dsh-plugin.
 *
 * 1. Scaffold a project into a temp dir (skip install).
 * 2. Assert the generated files exist and placeholders were replaced.
 * 3. (Optional) npm install + typecheck + build if `--with-install` is passed.
 *
 * Usage: node test/e2e.mjs [--with-install]
 */
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, existsSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const cli = path.join(repoRoot, 'bin', 'index.js')
const withInstall = process.argv.includes('--with-install')

const dir = mkdtempSync(path.join(tmpdir(), 'dsh-plugin-e2e-'))
const projectName = 'demo-greet'

function assert(cond, msg) {
  if (!cond) {
    console.error('✖ ' + msg)
    process.exit(1)
  }
  console.log('✔ ' + msg)
}

// 1. Scaffold (skip install so we can inspect first).
execFileSync(process.execPath, [cli, projectName, '--skip-install', '--description', 'E2E demo'], {
  cwd: dir,
  stdio: 'inherit',
})
const proj = path.join(dir, projectName)

// 2. Assert generated files + interpolation.
for (const f of [
  'package.json',
  'tsconfig.json',
  'tsconfig.build.json',
  'cordis.patch.yml',
  'cordis.dev.patch.yml',
  'src/index.ts',
  'README.md',
  '.gitignore',
]) {
  assert(existsSync(path.join(proj, f)), `generated ${f}`)
}
const pkg = JSON.parse(readFileSync(path.join(proj, 'package.json'), 'utf8'))
assert(pkg.name === 'dsh-' + projectName, `package name = ${pkg.name}`)
assert(pkg.description === 'E2E demo', 'description interpolated')
assert(pkg.dsh?.bundle?.patch === './cordis.patch.yml', 'dsh.bundle manifest present')
const devPatch = readFileSync(path.join(proj, 'cordis.dev.patch.yml'), 'utf8')
assert(devPatch.includes(path.join(proj, 'src', 'index.ts')), 'dev patch uses absolute src path')
assert(devPatch.includes('demo-greet'), 'dev patch plugin id interpolated')
const src = readFileSync(path.join(proj, 'src/index.ts'), 'utf8')
assert(src.includes("export const name = 'demo-greet'"), 'plugin name interpolated')
assert(!src.includes('__PLUGIN_NAME__'), 'no leftover placeholders in src')
const bundlePatch = readFileSync(path.join(proj, 'cordis.patch.yml'), 'utf8')
assert(bundlePatch.includes('name: dsh-demo-greet'), 'bundle patch uses package name')

// 3. Optional: install + typecheck + build.
if (withInstall) {
  console.log('\nInstalling dependencies…')
  execFileSync('npm', ['install', '--no-audit', '--no-fund'], { cwd: proj, stdio: 'inherit' })
  console.log('\nTypechecking…')
  execFileSync(path.join(proj, 'node_modules/.bin/tsc'), ['--noEmit'], { cwd: proj, stdio: 'inherit' })
  assert(true, 'typecheck passed')
  console.log('\nBuilding…')
  execFileSync('npm', ['run', 'build'], { cwd: proj, stdio: 'inherit' })
  assert(existsSync(path.join(proj, 'lib/index.js')), 'lib/index.js built')
  assert(existsSync(path.join(proj, 'lib/index.d.ts')), 'lib/index.d.ts built')
}

rmSync(dir, { recursive: true, force: true })
console.log('\n✓ e2e test passed' + (withInstall ? ' (with install/build)' : ''))
