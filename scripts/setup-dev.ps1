param(
    [switch]$SkipNpmInstall,
    [switch]$SkipGitHooks
)

Write-Host "=== Personal Slack Toolbar — Dev Setup ===" -ForegroundColor Cyan

# 1. Check prerequisites
$prereqs = @{
    "Node.js" = "node --version"
    "npm"     = "npm --version"
    "Git"     = "git --version"
}

$allPassed = $true
foreach ($name in $prereqs.Keys) {
    try {
        $output = Invoke-Expression $prereqs[$name] 2>&1
        if ($LASTEXITCODE -eq 0 -or -not $LASTEXITCODE) {
            Write-Host "  [OK] $name: $output" -ForegroundColor Green
        }
    } catch {
        Write-Host "  [MISSING] $name" -ForegroundColor Red
        $allPassed = $false
    }
}

if (-not $allPassed) {
    Write-Host "`nInstall missing prerequisites before proceeding." -ForegroundColor Red
    exit 1
}

# 2. Install npm dependencies (for tooling)
if (-not $SkipNpmInstall) {
    Write-Host "`nInstalling npm dependencies (ESLint, Vitest)..." -ForegroundColor Yellow
    npm install
    if ($LASTEXITCODE -ne 0) {
        Write-Host "npm install failed." -ForegroundColor Red
        exit 1
    }
    Write-Host "  [OK] Dependencies installed" -ForegroundColor Green
}

# 3. Setup Git hooks
if (-not $SkipGitHooks) {
    $hooksDir = ".git\hooks"
    $preCommitHook = Join-Path $hooksDir "pre-commit"
    
    # Create pre-commit hook for linting
    @"
#!/bin/sh
# Pre-commit hook: run ESLint on staged .js files
STAGED_FILES=`git diff --cached --name-only --diff-filter=ACM | findstr /i "\.js$"`
if [ -z "$STAGED_FILES" ]; then
    exit 0
fi
echo "Running ESLint on staged files..."
npx eslint \$STAGED_FILES
if [ \$? -ne 0 ]; then
    echo "ESLint failed. Fix errors before committing."
    exit 1
fi
"@ | Out-File -FilePath $preCommitHook -Encoding ASCII

    Write-Host "  [OK] Git pre-commit hook created" -ForegroundColor Green
}

# 4. Create Windhawk symlink directory
$windhawkDir = "$env:USERPROFILE\Documents\Windhawk\Scripts"
if (-not (Test-Path $windhawkDir)) {
    Write-Host "`nWindhawk scripts directory not found. Creating..." -ForegroundColor Yellow
    New-Item -ItemType Directory -Path $windhawkDir -Force | Out-Null
    Write-Host "  [OK] Created $windhawkDir" -ForegroundColor Green
} else {
    Write-Host "  [OK] Windhawk directory exists at $windhawkDir" -ForegroundColor Green
}

Write-Host "`n=== Setup complete ===" -ForegroundColor Cyan
Write-Host "Next steps:" -ForegroundColor White
Write-Host "  1. Copy src/windhawk/* to $windhawkDir"
Write-Host "  2. Enable scripts in Windhawk UI"
Write-Host "  3. Restart Slack Desktop"