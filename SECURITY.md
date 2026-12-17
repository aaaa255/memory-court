# Security policy

The hosted Memory Court site is static. It has no application backend, account
system, or project-managed API keys. The local preview server is for development
and listens on the loopback interface.

The optional court clerk runs in the visitor's browser. It sends the visitor's
messages, and the case data it reads, to the AI provider the visitor chooses,
with the visitor's own key. The browser keeps that key for this site. The
page's Content-Security-Policy allows connections only to this site and the
providers the clerk's settings list.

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
- Case text or another site's answer that makes the clerk change the page
  without the visitor asking, or send data anywhere but the visitor's provider.

For a confusing verdict or a regular bug, use the [contribution guide](CONTRIBUTING.md).
