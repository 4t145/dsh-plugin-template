#!/usr/bin/env node
/**
 * @4t145/create-dsh-plugin — scaffold a new DeepSeek Harness (DSH)
 * plugin project in TypeScript.
 *
 * Usage:
 *   npx @4t145/create-dsh-plugin <project-name> [options]
 *
 * Options:
 *   -p, --package-name <name>   npm package name (default: dsh-<project-name>)
 *   -d, --description <text>    plugin description
 *   -f, --force                 overwrite the target directory if it exists
 *       --skip-install          skip running "npm install" after scaffolding
 *   -h, --help                  show this help
 */
import { spawn } from 'node:child_process'
import { readdir, readFile, writeFile, mkdir } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const HELP = [
  '@4t145/create-dsh-plugin — scaffold a DSH plugin in TypeScript',
  '',
  'Usage:',
  '  npx @4t145/create-dsh-plugin <project-name> [options]',
  '',
  'Arguments:',
  '  project-name                  new project directory name (npm-safe lowercase;',
  '                                may be scoped like @scope/name)',
  '',
  'Options:',
  '  -p, --package-name <name>     npm package name (default: dsh-<project-name>)',
  '  -d, --description <text>      plugin description (default: "A DeepSeek Harness plugin")',
  '  -f, --force                   overwrite the target directory if it exists',
  '      --skip-install            skip running "npm install" after scaffolding',
  '  -h, --help                    show this help',
  '',
  'Examples:',
  '  npx @4t145/create-dsh-plugin greet',
  '  npx @4t145/create-dsh-plugin @acme/greet --description "Greeting tools"',
  '  npx @4t145/create-dsh-plugin greet --skip-install --force',
].join('\n')

/** Parse argv into options. */
function parseArgs(argv) {
  const opts = { packageName: null, description: 'A DeepSeek Harness plugin', force: false, skipInstall: false }
  const positional = []
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]
    switch (arg) {
      case '-h':
      case '--help':
        opts.help = true
        break
      case '-f':
      case '--force':
        opts.force = true
        break
      case '--skip-install':
        opts.skipInstall = true
        break
      case '-p':
      case '--package-name':
        opts.packageName = argv[++i]
        break
      case '-d':
      case '--description':
        opts.description = argv[++i]
        break
      default:
        if (arg.startsWith('-')) throw new Error('unknown option: ' + arg)
        positional.push(arg)
    }
  }
  return { ...opts, name: positional[0] }
}

const NAME_RE = /^[a-z0-9][a-z0-9-]*$/
const SCOPED_RE = /^@([a-z0-9][a-z0-9-]*(?:\.[a-z0-9][a-z0-9-]*)*)\/([a-z0-9][a-z0-9-]*)$/

/** Validate the project name and derive package/dir/plugin names. */
function resolveNames(input, packageNameOpt) {
  if (!input) throw new Error('missing project name\n\n' + HELP)
  let scope = null
  let base = input
  const scoped = SCOPED_RE.exec(input)
  if (scoped) {
    scope = scoped[1]
    base = scoped[2]
  } else if (!NAME_RE.test(input)) {
    throw new Error('invalid project name "' + input + '": use lowercase letters, digits and hyphens (e.g. greet-plugin)')
  }
  let pkg = packageNameOpt
  if (!pkg) pkg = base.startsWith('dsh-') ? base : 'dsh-' + base
  if (scope && !packageNameOpt) pkg = '@' + scope + '/' + pkg
  // Validate the final package name shape.
  if (pkg.startsWith('@')) {
    if (!SCOPED_RE.test(pkg)) throw new Error('invalid package name "' + pkg + '"')
  } else if (!NAME_RE.test(pkg)) {
    throw new Error('invalid package name "' + pkg + '": use lowercase letters, digits and hyphens')
  }
  return { dirName: base, packageName: pkg, pluginName: base, pluginId: base }
}

/** Recursively copy the template, interpolating placeholders. */
async function copyTemplate(templateDir, targetDir, vars) {
  await mkdir(targetDir, { recursive: true })
  const entries = await readdir(templateDir, { withFileTypes: true })
  for (const entry of entries) {
    const src = path.join(templateDir, entry.name)
    const dst = path.join(targetDir, entry.name)
    if (entry.isDirectory()) {
      await copyTemplate(src, dst, vars)
    } else {
      let content = await readFile(src, 'utf8')
      for (const [key, value] of Object.entries(vars)) {
        content = content.split(key).join(value)
      }
      let outPath = dst
      if (entry.name === '_gitignore') outPath = path.join(targetDir, '.gitignore')
      await writeFile(outPath, content, 'utf8')
    }
  }
}

/** Run "npm install" in the target directory. */
function runInstall(targetDir) {
  return new Promise((resolve) => {
    const child = spawn('npm', ['install', '--no-audit', '--no-fund'], {
      cwd: targetDir,
      stdio: 'inherit',
      shell: process.platform === 'win32',
    })
    child.on('error', (err) => {
      console.error('  ⚠ npm install failed to start: ' + err.message)
      resolve(false)
    })
    child.on('exit', (code) => resolve(code === 0))
  })
}

async function main() {
  const argv = process.argv.slice(2)
  let opts
  try {
    opts = parseArgs(argv)
    if (opts.help) {
      console.log(HELP)
      process.exit(0)
    }
    const names = resolveNames(opts.name, opts.packageName)
    const cwd = process.cwd()
    const targetDir = path.resolve(cwd, names.dirName)
    const srcPath = path.join(targetDir, 'src', 'index.ts')

    // Guard against overwriting an existing non-empty directory.
    let exists = false
    try {
      const entries = await readdir(targetDir)
      exists = entries.length > 0
    } catch { /* target does not exist */ }
    if (exists && !opts.force) {
      throw new Error('directory "' + names.dirName + '" already exists (use --force to overwrite)')
    }

    const templateDir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'template')
    const vars = {
      __PACKAGE_NAME__: names.packageName,
      __PLUGIN_NAME__: names.pluginName,
      __PLUGIN_ID__: names.pluginId,
      __PROJECT_NAME__: names.dirName,
      __DESCRIPTION__: opts.description,
      __ABSOLUTE_SRC_PATH__: srcPath,
    }

    await copyTemplate(templateDir, targetDir, vars)
    console.log('✔ Created TypeScript plugin project in ' + names.dirName + '/')
    console.log('  package name: ' + names.packageName)
    console.log('  plugin name : ' + names.pluginName)

    if (!opts.skipInstall) {
      console.log('  Installing dependencies…')
      const ok = await runInstall(targetDir)
      if (!ok) console.log('  ⚠ npm install did not complete — run "npm install" inside the project when ready.')
    }

    const next = [
      '',
      'Next steps:',
      '  cd ' + names.dirName,
      '',
      '  1) 本地开发（从 deepseek-harness 源码检出运行，改动即时热更新）：',
      '     pnpm dsh web --patch "$PWD/cordis.dev.patch.yml"',
      '     或：npx @deepseek-ai/dsh web --patch "$PWD/cordis.dev.patch.yml"',
      '     打开 http://127.0.0.1:3080，终端应打印 [' + names.pluginName + '] plugin loaded',
      '',
      '  2) 构建与类型检查：',
      '     npm run build',
      '     npm run typecheck',
      '',
      '  3) 作为组合包安装进 profile：',
      '     dsh plugin --profile <profile> add .',
      '     然后：dsh --profile <profile>',
      '',
    ].join('\n')
    console.log(next)
  } catch (err) {
    console.error('✖ ' + (err && err.message ? err.message : String(err)))
    process.exit(1)
  }
}

main()
