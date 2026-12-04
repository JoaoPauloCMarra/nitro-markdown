# nitro-markdown documentation

Start with the [README](../README.md) for the install steps and a first render.

## Guides

| Page | Read it when you want to |
| --- | --- |
| [Markdown support](markdown-support.md) | Know what a construct does, which option turns it on, and its edge cases. |
| [Theming](theming.md) | Change colors, spacing and fonts, or the style of one node type. |
| [Streaming](streaming.md) | Render LLM or chat output while it arrives. |
| [Headless](headless.md) | Parse to an AST or to plain text without rendering. |

## Reference

| Page | Contents |
| --- | --- |
| [API reference](api.md) | Every component, hook, function, prop, option, node type and error code. |
| [Security policy](../SECURITY.md) | Supported versions, URL and HTML rules, how to report a vulnerability. |
| [Changelog](../CHANGELOG.md) | Changes per release, with breaking changes first. |

## For maintainers

| Page | Contents |
| --- | --- |
| [Contributing](../CONTRIBUTING.md) | Repository layout, commands, tests and the release gate. In the repository only. |
| [Native libraries](native-libraries.md) | Which native libraries the package uses, and which were evaluated and rejected. |
| [Incremental parsing design](design/incremental-parsing.md) | A proposal, not implemented: parse only the new end of a stream, from md4c checkpoints. |

## For AI assistants

[`llms.txt`](../llms.txt) is a short index of these pages with the facts that an assistant needs first. It is in the repository root and in the installed package.
