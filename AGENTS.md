# Selah repository workflow

Selah's canonical GitHub repository is `delight0517/selah-bible-meditation`.
`main` is the source of truth and deploys the GitHub Pages site from the
repository root. `brainwire-app` is a separate repository and its permissions
do not grant access to Selah.

## Before changing files

1. Confirm the canonical checkout with `git remote get-url origin` and confirm
   it is `delight0517/selah-bible-meditation`. `main` is the only integration
   branch; do not create task branches or worktrees.
2. Before editing, run `~/.codex/bin/app-integration-guard new-branch /Users/rogan/Documents/Codex/local-workspaces/selah-bible-meditation`
   as the policy check. Its rejection is expected: continue on canonical `main` and
   never bypass it with `git switch -c`, `git branch`, a clone, or another
   worktree.
3. Inspect `git status --short --branch`, exact diffs, active build/processes,
   and `~/.codex/bin/agent-coord status`. Claim one exclusive lease for the
   exact files before editing. Preserve unrelated dirty paths; when an owned
   change overlaps unowned work, stop only that slice and record its owner and
   next action.
4. Work in one small, reviewable feature slice on `main`. For connected
   features, update the producer, shared contract, and consumers in dependency
   order, using one repository-local commit per accepted slice. Run the
   narrowest relevant check, then verify
   `~/.codex/bin/app-integration-guard check <canonical-repository>` before
   beginning another slice.

## Before publishing `main`

1. Fetch `origin` and inspect the local integration branch against it:

   ```sh
   git rev-list --left-right --count HEAD...origin/main
   git log --oneline origin/main..HEAD
   git log --oneline HEAD..origin/main
   ```

2. Reconcile `origin/main` changes before publishing. Never force-push or reset
   away commits. If the same file changed on both sides and the correct result
   is unclear, preserve both versions and record the exact conflict.
3. Publish only after the requested review/release authorization. Verify the
   remote commit and Pages deployment separately; a successful push alone is
   not deployment proof.

## Shared feature ownership and release

Follow [PLATFORM_RELEASE.md](PLATFORM_RELEASE.md) for every feature change.
Coordinate behavior across independent web, Windows, macOS and iOS implementations.
Do not force native apps to use hosted web UI. Register functional changes in
`contracts/feature-parity.json` with a feature ID/revision, acceptance criteria,
affected paths and all platform owners/statuses. Increment revision on behavior
changes and reassess all platforms; stale targets stay pending. Existing generated
`mobile/www` stays generated until its architecture is explicitly changed.
Run `npm --prefix mobile run copy:web` and `node scripts/check-platform-source.mjs`
and `node scripts/check-feature-parity.mjs` before a PR. iOS and iPhone are the
same target. Record source parity, web
deployment, native packaging, installation and runtime verification separately
in TODO.md. Never report a native install or Microsoft Store release from a web
deployment alone. Keep Windows launcher package and shared UI versions distinct.
Run `node scripts/check-feature-parity.mjs --release` before declaring a unified
release complete. Sending a Mac request is not acknowledgement or implementation.
Use the same feature ID/revision for requests and replies; do not duplicate jobs.

## Checkout inventory

Keep one canonical checkout on `main`. Retire old task checkouts only after
their required changes are integrated or the user explicitly authorizes their
discard, and after checking active processes and ownership. Do not create a
replacement checkout or branch to work around dirty canonical files; use
disjoint owned paths or preserve the conflicting slice in the task checkpoint.


## Safe macOS builds

- Use one reusable ignored derived-data directory at `work/selah-macos-derived`; do not create a new DerivedData path per edit or build.
- Routine UI verification uses a Debug build. Do not create `.xcarchive` artifacts for ordinary source checks or UI work.
- Before launching a built app, run `~/.codex/bin/workflow-control verify-mac <exact-app-path>` and `codesign --verify --deep --strict <exact-app-path>`. Stop if the gate fails; never launch an unsigned, rejected or quarantined build as a workaround.
- Do not use `CODE_SIGNING_ALLOWED=NO` to run a local macOS app. Local builds need no notarization; use the existing valid local signing setup. Distribution archives are separate and require explicit release scope.
- Reuse the existing build cache. Remove generated artifacts only after associated build/test processes have stopped and no verification is using them. Keep one newest authorized distribution archive at most.

## Shared web and iOS work

Read [docs/SHARED_APP_RULES.md](docs/SHARED_APP_RULES.md) first and finish with `node scripts/ship-check.mjs`.
