#pragma once

#include <cstddef>
#include <string>
#include <vector>

namespace NitroMarkdown {

/** Marks a `$` that came from `\(` or `\)`. The parser engine lets such a `$` open or close math next to any character. */
constexpr char kMathSentinel = '\x01';

/** One rewritten two-byte delimiter. `original` is its second character: `(`, `)`, `[` or `]`. */
struct DelimiterEdit {
    std::size_t pos;
    char original;
};

/**
 * Rewrites each matched `\( … \)` to `$ … $` and `\[ … \]` to `$$ … $$` in place.
 * Every delimiter keeps its two bytes, so source offsets stay valid. Fenced code
 * and code spans are left as written. Returns the edits in source order.
 */
std::vector<DelimiterEdit> rewriteLatexDelimiters(std::string& text);

/**
 * Appends `size` bytes of the rewritten text that start at byte `beg`, with the edits undone.
 * `verbatim` restores the source (`\(`), for code and TeX. Otherwise an edit whose two
 * bytes are both in the range becomes the character Markdown prints for the escape (`(`),
 * and a lone sentinel next to parsed math is dropped.
 */
void appendWithoutDelimiterEdits(
    std::string& out,
    const std::string& rewritten,
    const std::vector<DelimiterEdit>& edits,
    std::size_t beg,
    std::size_t size,
    bool verbatim
);

} // namespace NitroMarkdown
