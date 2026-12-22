// Says "full" when a change touches something only the installer can deliver, otherwise "quick".
// Usage: node desktop/needs-installer.mjs <previous version tag>
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'

const tag = process.argv[2], git = (...a) => execFileSync('git', a, { encoding: 'utf8', maxBuffer: 5e7 })
const installerOnly = /^(desktop\/(?!server\.js|make-update\.mjs|needs-installer\.mjs)|edition\.json$)/
// Same packages, ignoring the app's own version number?
const packages = (pkg, lock) => { const p = JSON.parse(pkg), l = JSON.parse(lock).packages; delete l['']; return JSON.stringify([p.dependencies, l]) }
let full = !tag
if (tag) {
  full = git('diff', '--name-only', tag, 'HEAD').split('\n').some(f => installerOnly.test(f))
    || packages(git('show', tag + ':package.json'), git('show', tag + ':package-lock.json')) !== packages(readFileSync('package.json', 'utf8'), readFileSync('package-lock.json', 'utf8'))
}
console.log(full ? 'full' : 'quick')
