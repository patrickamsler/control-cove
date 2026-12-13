# Releases

This page explains how a commit on `main` becomes a published Docker image.

## The short version

Merge to `main` and a new version is tagged and published automatically. The commit
messages decide the version number, which is why commits must be
[conventional](https://www.conventionalcommits.org) (a commitlint hook checks them).

| Commit message contains | Version bump |
| ----------------------- | ------------ |
| `BREAKING CHANGE`       | major        |
| `feat:`                 | minor        |
| `fix:` or anything else | patch        |

## What the workflow does

`.github/workflows/release.yml` runs on every push to `main`:

1. Runs the test workflow. Nothing is released if it fails.
2. Derives the next version from the commit messages since the last tag and pushes the
   tag as `vX.Y.Z`.
3. Builds the image for `linux/amd64`, `linux/arm64` and `linux/arm/v7`, with
   `VITE_SERVER_URL` empty (same origin; see [Docker image internals](docker-image.md)).
4. Pushes it to Docker Hub as `patrickamsler/control-cove:X.Y.Z` and
   `patrickamsler/control-cove:latest`.

The Docker Hub login uses the `DOCKERHUB_USERNAME` and `DOCKERHUB_TOKEN` repository
secrets.
