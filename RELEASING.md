# Releasing

Releases are cut by CI from a version tag. Nothing is published from a laptop.

1. Move the `[Unreleased]` notes in `CHANGELOG.md` under `## [x.y.z] - YYYY-MM-DD`.
2. `npm version x.y.z --no-git-tag-version`, commit, push to `main`, and wait for CI to pass.
3. `git tag vx.y.z && git push origin vx.y.z`.

The **Release** workflow then checks that the tag matches `package.json` and the changelog, runs
every check, publishes to npm with provenance, and creates the GitHub release from the
changelog notes. The `release` environment can require an approval before publishing.

## One-time setup

- **npm trusted publisher:** on npmjs.com, package `sitetrail` → Settings → Trusted publishing →
  GitHub Actions: organization `ndsx-fr`, repository `sitetrail`, workflow `release.yml`,
  environment `release`. No npm token is stored in GitHub.
- **GitHub environment:** repository Settings → Environments → `release`, with required reviewers
  if publishing should wait for an approval.
