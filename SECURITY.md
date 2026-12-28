# Security Policy

## Supported versions

| Version | Supported |
| ------- | --------- |
| 0.2.x   | Yes       |

Only the latest minor release line gets security fixes.

## Security model

Apps often render Markdown that they do not trust: LLM output, chat messages, user posts. This page says what the package guarantees and what the app must do.

### Parser

- The C++ parser (a vendored md4c fork) runs over JSI. It keeps no shared state between parses. A seeded fuzz corpus and a CommonMark and GFM conformance corpus run in the test gate.
- The input has a size limit at two layers:
  - JavaScript: input above `options.maxInputLength` (default 10,485,760 UTF-8 bytes) fails with `input_too_large` before the native call.
  - C++: the parser applies the same limit in bytes. A document above the AST limits (100,000 nodes, 64 MiB of AST JSON) fails with `input_too_complex`.
- The native session (`MarkdownSession`) limits its buffer to 10,485,760 UTF-8 bytes and rejects invalid ranges with typed errors. Session ranges are JavaScript UTF-16 units.

### Links and images

- The built-in link handler checks the URL before it calls `Linking` from `nitro-links`. It opens only `http:`, `https:`, `mailto:`, `tel:` and `sms:`. It never opens other schemes, such as `javascript:`, `data:`, `file:` or `intent:`.
- A custom `onLinkPress` receives the original href, which is not validated and can have an unsafe scheme. Return `false` only for links that you handle. Return `true` or nothing, and the validated handler opens the link. Never pass an untrusted href to `Linking.openURL` without a check of its scheme.
- Remote images (`http:` and `https:` only) load by default. For untrusted Markdown in an app that must not make requests to unknown hosts, set `imageOptions={{ remoteImages: "deny" }}`, or limit the hosts with `imageOptions={{ allowedHosts: [...] }}`. An empty host list denies every host. These rules apply to the built-in image renderer. A custom renderer is the app's responsibility.
- Raw HTML becomes AST nodes only with `options.html` (default `false`). The package never runs HTML or scripts and opens no web view.

### Dependencies

- Vendored native code: `cpp/nitromd/` (md4c, MIT). `cpp/nitromd/UPSTREAM.md` records the upstream revision and the local changes. An upstream security fix needs an update of the vendored copy.
- RaTeX `0.1.16` draws math formulas. The app build downloads it: Swift Package Manager on iOS, Maven Central on Android. The version is exact on both platforms. On Android the build also downloads `kotlinx-serialization-json` 1.8.1.
- Peer dependencies: `nitro-core` (one exact build), `nitro-ui-core` and `nitro-ui-renderer` (`0.7.x` or `0.8.x`), `nitro-links` (`0.7.x` or `0.8.x`), and React `19.3.0`. The app supplies them. See the compatibility table in `README.md`.

## Reporting a vulnerability

Report a security issue in private through GitHub. Do not open a public issue, pull request or discussion.

- https://github.com/JoaoPauloCMarra/nitro-markdown/security/advisories/new

Include the affected version, the Markdown input that causes the issue, the platform (iOS or Android) and a minimal reproduction. You get a response within 7 days. A fix ships in the next patch release of the supported line.
