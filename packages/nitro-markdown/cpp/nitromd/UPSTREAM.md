# NitroMD parser engine

`nitromd.c` / `nitromd.h` are this package's owned, vendored Markdown parsing
engine. They are a hardened fork of **md4c**, not a runtime dependency. Nothing
external is fetched at install or build time; the engine ships as package source.

## Upstream

- Project: md4c, a Markdown parser for C (https://github.com/mity/md4c)
- Author: Martin Mitáš, © 2016–2026
- License: MIT (retained in the `nitromd.h` / `nitromd.c` headers)

- Synced from upstream release `v0.6.0` (tag commit
  `d4eeb1ace5d0a64d6a1245e97bf9c8105c4f3df7`, 2026-09-17). The previous sync was upstream `master` at
  `3e7ace20d262028baf702db9850520f017c25591` (2026-08-17).
- This release contains the upstream 0.6.0 fixes: error-path memory management (#398, #399, #400), list ending (#413),
  thematic break after a link reference definition (#414), the sparse-table output guard (#345), and URI autolink scheme
  validation (#368). It also adds the opt-in insert, highlight, footnote, admonition, superscript, subscript, spoiler and
  blank-line extensions. NitroMarkdown keeps its existing enabled flag set,
  so new upstream extensions remain opt-in and do not change the package grammar.

## Local modifications

The fork is deliberately minimal so upstream fixes stay easy to re-apply:

1. **Renamed files.** `md4c.h` → `nitromd.h`, `md4c.c` → `nitromd.c`. Generic
   upstream basenames collide with another md4c copy in a shared header search
   path, and the wrong header then compiles into the wrong translation unit.
2. **Namespaced the exported symbol.** The md4c engine exports exactly one global symbol,
   `md_parse` (everything else is `static`). `nitromd.h` defines
   `md_parse` → `nitromd_parse` so two md4c-based static libraries can link into
   one binary without a duplicate-symbol error.
3. **Source-offset callback extension.** NitroMarkdown retains the callback
   `MD_OFFSET` argument and block range fields that its AST wrapper needs. The
   current upstream parser does not expose those callback offsets, so this
   small ABI-local change is re-applied when syncing upstream.
4. **Standalone display-math fences.** With the existing math flag enabled,
   NitroMarkdown recognizes exact line-oriented `$$` fences and reuses the
   existing fenced-code storage and callbacks to emit opaque math content.
5. **Explicit capacity bounds.** Label-table growth checks both the stored
   unsigned capacity and allocation byte size before narrowing. The fixed
   admonition tag lengths are explicitly converted to `MD_OFFSET`.
6. **Tables interrupt a paragraph.** As in GFM, a delimiter row turns the last
   line of a paragraph into a table head when that line has the same number of
   cells (`md_can_table_interrupt_paragraph`, and the split in
   `md_process_line`). Upstream needs a blank line before the table.
7. **Permissive autolink ends.** A URL path may hold balanced parentheses, a
   dot that ends the URL is left out of it, and `:`, `"` and `'` may follow a
   URL (`md_analyze_permissive_autolink`).
8. **Math sentinel.** A `$` with the byte `0x01` on its outer side only opens
   or only closes a math span, next to any character. The C++ wrapper writes
   that byte when it rewrites `\(` and `\)` (`cpp/core/MathDelimiters`).
9. **Scripts hold no whitespace.** With the superscript or subscript flag, `^` or
   a single `~` is a delimiter only when its partner is on the same line with
   text and no whitespace between them (`md_script_has_partner`), as in
   Pandoc. Upstream reads `mc^2 and 2^10` as a superscript.
10. **Entity table.** `nitromd_entity.c` / `nitromd_entity.h` are upstream
   `src/entity.c` / `src/entity.h` from the same release, with the lookup
   renamed to `nitromd_entity_lookup`. `cpp/core/Entities` uses it to decode
   entities, which upstream leaves to its HTML renderer.

Changes 6 to 9 carry a `NitroMarkdown:` comment in the source. Everything else is stock md4c. When resolving the 0.6.0 sync, the table-row code uses the upstream cell-offset logic with the
source-offset arguments added, and the reference-definition thematic break fix records the break's source range. The C++ wrapper lives in
`../core/NitroMD4CParser.{hpp,cpp}` and is the only intended entry point.

## Build wiring

- UTF-8 mode: `nitromd.c` defines `MD4C_USE_UTF8` when no encoding macro is set.
- iOS: `Package.swift` compiles `cpp/` in the C++ target and adds `cpp/nitromd`
  to its private header search paths.
- Android: `android/nitro-ui.cmake` adds `nitromd.c` and `nitromd_entity.c` to
  the `NitroMarkdown` target, with `cpp/nitromd` as a private include directory.

## Syncing upstream

1. Diff the new upstream `md4c.c` / `md4c.h` against `nitromd.c` / `nitromd.h`.
2. Re-apply only the local changes above (including the `#include
   "nitromd.h"` line in `nitromd.c` and the `#define md_parse nitromd_parse`
   block in `nitromd.h`).
3. Run `bun run test:cpp` and update the synced upstream commit above.
