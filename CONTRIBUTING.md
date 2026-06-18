# Contributing

## Development Setup

1. **Prerequisites**:
   - Windows 10/11
   - [Windhawk](https://windhawk.net) installed
   - Slack Desktop installed
   - Node.js 18+ (for tooling — linting, tests only)
   - Git

2. **Clone and install**:
   ```powershell
   git clone <repo-url>
   cd personal-slack-toolbar
   npm install   # installs ESLint, Vitest
   ```

3. **Setup Windhawk**:
   - Symlink or copy `src/windhawk/` scripts to `%USERPROFILE%\Documents\Windhawk\Scripts\`
   - Enable both scripts in Windhawk UI
   - Restart Slack to reload scripts

4. **Testing**:
   ```powershell
   npx vitest run        # unit tests
   npx vitest --watch    # watch mode
   ```

## Branch Naming

- `feature/<name>` — new features
- `hotfix/<name>` — emergency fixes
- Format: `kebab-case`

## Commit Convention

Use [Conventional Commits](https://www.conventionalcommits.org/):

- `feat(scope): description` — new feature (minor bump)
- `fix(scope): description` — bug fix (patch bump)
- `docs(scope): description` — documentation only
- `chore(scope): description` — CI, tooling, refactors
- `BREAKING CHANGE:` — major bump

Examples:
```
feat(sinks): add local .md file append
fix(composer): correct hotkey toggle race condition
docs(readme): update install instructions
```

## PR Workflow

1. Branch from `develop`
2. Implement changes
3. Ensure all tests pass: `npx vitest run`
4. Ensure lint passes: `npx eslint src/`
5. Open PR to `develop`
6. Squash-merge on approval
7. Release: merge `develop` → `main` with version tag

## Code Style

- ES2020 target (Slack's Chromium version)
- No external npm runtime dependencies (scripts run in Windhawk's isolated context)
- Test logic only in Node.js; DOM-dependent code must be manually verified
- Use `const`/`let`, arrow functions, template literals
- JSDoc comments on exported functions