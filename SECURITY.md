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
