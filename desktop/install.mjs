// Builds the Windows app, puts it in your user's Programs folder and adds the shortcuts.
import { packager } from '@electron/packager'
import { execFileSync } from 'node:child_process'
import { cpSync, existsSync, rmSync } from 'node:fs'
import path from 'node:path'

const packOnly = process.argv[2] === 'pack', platform = (!packOnly && process.argv[2]) || 'win32', root = path.resolve(import.meta.dirname, '..')
const [built] = await packager({
  dir: root, out: path.join(root, 'dist'), overwrite: true, platform, arch: 'x64', electronVersion: '45.8.2', name: 'Stat Fiend', executableName: 'Stat Fiend',
  icon: path.join(root, 'desktop', 'stat-fiend-icon.ico'), asar: false, prune: true, win32metadata: { CompanyName: 'Aruld', FileDescription: 'Stat Fiend', ProductName: 'Stat Fiend' },
  ignore: [/^\/(dist|update|release|test|\.github|\.git)($|\/)/, /^\/node_modules\/@next\/swc-/, /tsbuildinfo$/, /^\/\.next\/(cache|dev)($|\/)/, /^\/(app|components|lib)($|\/)/, /\.(bat|md)$/],
})
if (packOnly || process.platform !== 'win32') { console.log('Built', built); process.exit() }

const home = path.join(process.env.LOCALAPPDATA, 'Programs', 'Stat Fiend'), exe = path.join(home, 'Stat Fiend.exe')
try { execFileSync('taskkill', ['/f', '/t', '/im', 'Stat Fiend.exe'], { stdio: 'ignore' }) } catch {} // fine if it isn't open
// Tidy away the app's old name, Aruld Stats.
try { execFileSync('taskkill', ['/f', '/t', '/im', 'Aruld Stats.exe'], { stdio: 'ignore' }) } catch {}
rmSync(path.join(process.env.LOCALAPPDATA, 'Programs', 'Aruld Stats'), { recursive: true, force: true, maxRetries: 10, retryDelay: 300 })
if (existsSync(home)) rmSync(home, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 })
cpSync(built, home, { recursive: true })
execFileSync('powershell', ['-NoProfile', '-NonInteractive', '-Command', `
  $ErrorActionPreference = 'Stop'
  $shell = New-Object -ComObject WScript.Shell
  foreach ($place in 'Desktop', 'Programs') {
    $link = $shell.CreateShortcut((Join-Path ([Environment]::GetFolderPath($place)) 'Stat Fiend.lnk'))
    $link.TargetPath = $env:ARULD_EXE
    $link.WorkingDirectory = Split-Path $env:ARULD_EXE
    $link.IconLocation = Join-Path (Split-Path $env:ARULD_EXE) 'resources\\app\\desktop\\stat-fiend-icon.ico'
    $link.Save()
    Remove-Item (Join-Path ([Environment]::GetFolderPath($place)) 'Aruld Stats.lnk') -ErrorAction SilentlyContinue
  }`], { stdio: 'inherit', env: { ...process.env, ARULD_EXE: exe } })
rmSync(path.join(root, 'dist'), { recursive: true, force: true })
console.log('\nInstalled.')
