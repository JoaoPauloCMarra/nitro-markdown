#include "ParserOptionsMapping.hpp"

namespace margelo::nitro::Markdown {

InternalParserOptions toInternalParserOptions(const ParserOptions& options) {
    InternalParserOptions internalOpts;
    internalOpts.gfm = options.gfm.value_or(true);
    internalOpts.math = options.math.value_or(true);
    internalOpts.html = options.html.value_or(false);
    internalOpts.latexDelimiters = options.latexDelimiters.value_or(false);
    internalOpts.footnotes = options.footnotes.value_or(false);
    internalOpts.highlight = options.highlight.value_or(false);
    internalOpts.insert = options.insert.value_or(false);
    internalOpts.superscript = options.superscript.value_or(false);
    internalOpts.subscript = options.subscript.value_or(false);
    internalOpts.sourceOffsets = options.sourceOffsets.value_or(true);
    internalOpts.maxInputLength = resolveMaxInputBytesAs<size_t>(options.maxInputLength);
    return internalOpts;
}

} // namespace margelo::nitro::Markdown
