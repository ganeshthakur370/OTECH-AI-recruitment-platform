$ErrorActionPreference = 'Stop'

function Invoke-Checked {
    param([string]$Command, [string[]]$Arguments)
    & $Command @Arguments
    if ($LASTEXITCODE -ne 0) {
        throw "$Command $($Arguments -join ' ') failed with exit code $LASTEXITCODE"
    }
}

if (-not (Get-Command git -ErrorAction SilentlyContinue)) {
    throw 'Git is required. Install Git for Windows and reopen PowerShell.'
}
if (-not (Get-Command docker -ErrorAction SilentlyContinue)) {
    throw 'Docker Desktop is required. Install/start Docker Desktop and retry.'
}
if (-not (Test-Path '.git')) {
    Invoke-Checked 'git' @('init', '--initial-branch=main')
}
$branch = (git branch --show-current).Trim()
if ($branch -ne 'main') {
    Invoke-Checked 'git' @('branch', '-M', 'main')
}
$remote = git remote get-url origin 2>$null
if ($LASTEXITCODE -ne 0 -or [string]::IsNullOrWhiteSpace(($remote | Out-String).Trim())) {
    $remoteUrl = Read-Host 'Enter the GitHub repository URL (HTTPS or SSH)'
    if ($remoteUrl -notmatch '^(https://github\.com/|git@github\.com:)') {
        throw 'Enter a valid GitHub HTTPS or SSH repository URL.'
    }
    Invoke-Checked 'git' @('remote', 'add', 'origin', $remoteUrl.Trim())
}
if (-not (Test-Path '.env')) {
    Copy-Item .env.example .env
    Write-Host 'Created .env from .env.example. Edit its secrets and database settings, then run this script again.'
    exit 1
}

Invoke-Checked 'docker' @('info', '--format', '{{.ServerVersion}}')
Invoke-Checked 'npm' @('ci')
Invoke-Checked 'npm' @('run', 'db:generate')
Invoke-Checked 'npm' @('run', 'format:check')
Invoke-Checked 'npm' @('run', 'typecheck')
Invoke-Checked 'npm' @('test')
Invoke-Checked 'npm' @('run', 'build:api')
Invoke-Checked 'npm' @('run', 'build:web')
Invoke-Checked 'docker' @('build', '-f', 'apps/api/Dockerfile', '-t', 'otech-api:release', '.')
Invoke-Checked 'docker' @('build', '-f', 'apps/web/Dockerfile', '-t', 'otech-web:release', '.')

$confirmation = Read-Host 'All checks and Docker builds passed. Commit all project files and push main to GitHub? [y/N]'
if ($confirmation -notmatch '^(y|yes)$') {
    Write-Host 'Release cancelled. No Git commit or push was made.'
    exit 0
}
Invoke-Checked 'git' @('add', '-A')
git diff --cached --quiet
$hasChanges = $LASTEXITCODE -ne 0
if ($hasChanges) {
    $commitMessage = Read-Host 'Commit message (blank uses Deploy OTech)'
    if ([string]::IsNullOrWhiteSpace($commitMessage)) { $commitMessage = 'Deploy OTech' }
    Invoke-Checked 'git' @('commit', '-m', $commitMessage)
}
Invoke-Checked 'git' @('push', '-u', 'origin', 'main')
Write-Host 'Pushed to main. GitHub Actions is now running the CI/CD workflow.'
