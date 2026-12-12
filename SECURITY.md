# Security policy

The hosted Memory Court site is static. It has no application backend, account
system, or project-managed API keys. The local preview server is for development
and listens on the loopback interface.

## Report privately

Use GitHub's private vulnerability reporting on the repository. Open its
**Security** tab and choose **Report a vulnerability**. Do not post a public
issue or PR with a vulnerability report.

Include the affected version or commit, the browser or Node.js version, what
you observed, and the smallest safe reproduction you can provide. Remove
personal information and secrets from any attachments.

## Scope

- Cross-site scripting through case text, labels, or other case-controlled content.
- Path traversal or unintended file access through `scripts/serve.mjs`.

For a confusing verdict or a regular bug, use the [contribution guide](CONTRIBUTING.md).
