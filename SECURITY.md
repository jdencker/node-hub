# Security

## Deployment boundary

Node Hub is intended for a trusted private LAN or VPN. It is not designed for
direct exposure to the public internet. The `X-App-Client` header is a
same-origin mutation guard, not user authentication.

Operators should restrict access at the network boundary, use a strong shared
node API key for hardware-control requests, and keep Postgres and the backend's
debug port bound to loopback as shown in the provided Compose configuration.

## Reporting a vulnerability

Please do not disclose suspected vulnerabilities in a public issue. Use
GitHub's private vulnerability-reporting feature for this repository so the
report can be reviewed before details are published.
