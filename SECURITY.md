# Security policy

The hosted Memory Court site is static. It has no application backend, account
system, or project-managed API keys. The local preview server is for development
and listens on the loopback interface.

The optional court clerk runs in the visitor's browser. It sends the visitor's
messages, and the case data it reads, to the AI provider the visitor chooses,
with the visitor's own key. The browser keeps that key for this site.

The clerk can also ask two partner agent sites,
[Deadline Desk](https://deadline-desk-agent.pages.dev/) and
[Spare Hours](https://spare-hours-agent.pages.dev/). Each time, a card first
names the site and shows the start of the request, and nothing is sent unless
the visitor agrees. The page's Content-Security-Policy allows connections only
to this site, the AI providers it names, a model on the visitor's own computer,
and those two sites.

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
  without the visitor asking, ask a partner site without the visitor's consent,
  or send data to anyone but the visitor's provider and those partner sites.

For a confusing verdict or a regular bug, use the [contribution guide](CONTRIBUTING.md).
