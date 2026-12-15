# Security Policy

## Supported Versions

Security fixes go into the [latest release](https://github.com/homer-dashboard/homer/releases/latest) only.

| Version        | Supported          |
| -------------- | ------------------ |
| Latest release | :white_check_mark: |
| Older releases | :x:                |

## Reporting a Vulnerability

Please report vulnerabilities privately, through [GitHub's private vulnerability reporting](https://github.com/homer-dashboard/homer/security/advisories/new), and not in a public issue, discussion or pull request.

Include the affected version, the steps to reproduce and the impact. We'll follow up in the advisory, and credit you there unless you'd rather not be named.

`config.yml` is served at `/assets/config.yml`, so anything in it, API keys included, can be read by anyone who can open the dashboard. This is by design and [documented](docs/customservices.md), so it isn't a vulnerability on its own.

## Verifying what you run

Each release zip and image is built by the [release workflow](.github/workflows/release.yml), which attests where it came from and what it holds. Download `homer.zip`, `homer.zip.sha256`, `homer.zip.sigstore.jsonl` and `homer-image.sigstore.jsonl` from the release, then check them with the [GitHub CLI](https://cli.github.com/), using that release's tag:

```sh
sha256sum -c homer.zip.sha256
gh attestation verify homer.zip --bundle homer.zip.sigstore.jsonl --repo homer-dashboard/homer \
  --signer-workflow homer-dashboard/homer/.github/workflows/release.yml
gh attestation verify oci://homerdashboard/homer:<tag> --bundle homer-image.sigstore.jsonl --repo homer-dashboard/homer \
  --signer-workflow homer-dashboard/homer/.github/workflows/release.yml
```

Add `--predicate-type https://spdx.dev/Document/v2.3` to check the SBOM, which lists the JavaScript dependencies. Signed in with `gh auth login`, you can leave out `--bundle`, so the GitHub CLI fetches the attestations itself.
