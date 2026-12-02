#pragma once

#include <cstddef>
#include <string>

namespace NitroMarkdown {

/**
 * Appends the character of one entity reference ("&amp;", "&#169;", "&#x1F600;") to `out`
 * as UTF-8. A name that HTML does not define is appended as written.
 */
void appendDecodedEntity(std::string& out, const char* text, size_t size);

} // namespace NitroMarkdown
