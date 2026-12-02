#include "MathDelimiters.hpp"

#include <algorithm>
#include <string_view>

namespace NitroMarkdown {

namespace {

constexpr std::size_t npos = std::string::npos;
// A code span or a formula longer than this is not looked for, so a text of
// unmatched openers costs linear time.
constexpr std::size_t kMaxSpanBytes = 1 << 16;
// How far back `](` is looked for. A longer link destination is not expected.
constexpr std::size_t kMaxDestinationBytes = 2048;

bool isBlank(char ch) { return ch == ' ' || ch == '\t'; }

bool isAsciiSpaceOrPunct(char ch) {
    const auto byte = static_cast<unsigned char>(ch);
    if (byte <= ' ') return true;
    if (byte >= 0x7F) return false;
    const bool alnum =
        (byte >= '0' && byte <= '9') || (byte >= 'A' && byte <= 'Z') || (byte >= 'a' && byte <= 'z');
    return !alnum;
}

std::size_t lineEnd(std::string_view text, std::size_t from) {
    const std::size_t end = text.find('\n', from);
    return end == npos ? text.size() : end;
}

/** True when the line that starts at `from` holds only spaces and tabs. */
bool isBlankLine(std::string_view text, std::size_t from) {
    std::size_t index = from;
    while (index < text.size() && (isBlank(text[index]) || text[index] == '\r')) index += 1;
    return index >= text.size() || text[index] == '\n';
}

/** Skips the indent and the quote markers before the content of a line. */
std::size_t contentStart(std::string_view text, std::size_t from) {
    std::size_t index = from;
    while (index < text.size() && (isBlank(text[index]) || text[index] == '>')) index += 1;
    return index;
}

std::size_t runLength(std::string_view text, std::size_t from, char ch) {
    std::size_t index = from;
    while (index < text.size() && text[index] == ch) index += 1;
    return index - from;
}

/** The index after the code fence that opens at `open`; the end of the text when it never closes. */
std::size_t skipFence(std::string_view text, std::size_t open, char fence, std::size_t length) {
    std::size_t line = lineEnd(text, open);
    while (line < text.size()) {
        const std::size_t start = contentStart(text, line + 1);
        const std::size_t run = runLength(text, start, fence);
        const std::size_t end = lineEnd(text, line + 1);
        if (run >= length) {
            std::size_t rest = start + run;
            while (rest < end && (isBlank(text[rest]) || text[rest] == '\r')) rest += 1;
            if (rest == end) return end;
        }
        line = end;
    }
    return text.size();
}

/** The index after the code span that opens with `length` backticks at `open`, or `npos` when it never closes. */
std::size_t skipCodeSpan(std::string_view text, std::size_t open, std::size_t length) {
    std::size_t index = open + length;
    const std::size_t limit = std::min(text.size(), index + kMaxSpanBytes);
    while (index < limit) {
        if (text[index] == '\n' && isBlankLine(text, index + 1)) return npos;
        if (text[index] != '`') {
            index += 1;
            continue;
        }
        const std::size_t run = runLength(text, index, '`');
        if (run == length) return index + run;
        index += run;
    }
    return npos;
}

/** True when `index` is in a link destination: `](` comes before it with no space between. */
bool inLinkDestination(std::string_view text, std::size_t index) {
    // A run of text with no space is not scanned whole for each delimiter in it.
    const std::size_t floor = index > kMaxDestinationBytes ? index - kMaxDestinationBytes : 0;
    while (index > floor) {
        const char ch = text[index - 1];
        if (ch == ' ' || ch == '\t' || ch == '\n') return false;
        if (ch == '(' && index >= 2 && text[index - 2] == ']') return true;
        index -= 1;
    }
    return false;
}

/**
 * The index of the `\)` or `\]` that closes math opened before `from`, or `npos`.
 * Math ends at a blank line, and `$` or a backtick inside it would pair with
 * something else in the parser, so those leave the delimiters as written.
 */
std::size_t findClose(std::string_view text, std::size_t from, char open, char close) {
    bool hasContent = false;
    std::size_t index = from;
    const std::size_t limit = std::min(text.size(), from + kMaxSpanBytes);
    while (index < limit) {
        const char ch = text[index];
        if (ch == '$' || ch == '`') return npos;
        if (ch == '\n') {
            if (isBlankLine(text, index + 1)) return npos;
            index += 1;
            continue;
        }
        if (ch == '\\' && index + 1 < text.size()) {
            const char next = text[index + 1];
            if (next == close) return hasContent ? index : npos;
            if (next == open) return npos;
            hasContent = true;
            index += 2;
            continue;
        }
        if (!isBlank(ch) && ch != '\r') hasContent = true;
        index += 1;
    }
    return npos;
}

} // namespace

std::vector<DelimiterEdit> rewriteLatexDelimiters(std::string& text) {
    std::vector<DelimiterEdit> edits;
    bool atLineStart = true;
    std::size_t index = 0;
    while (index < text.size()) {
        if (atLineStart) {
            atLineStart = false;
            const std::size_t start = contentStart(text, index);
            if (start < text.size() && (text[start] == '`' || text[start] == '~')) {
                const std::size_t run = runLength(text, start, text[start]);
                if (run >= 3) {
                    index = skipFence(text, start, text[start], run);
                    continue;
                }
            }
        }
        const char ch = text[index];
        if (ch == '\n') {
            atLineStart = true;
            index += 1;
            continue;
        }
        if (ch == '`') {
            const std::size_t run = runLength(text, index, '`');
            const std::size_t after = skipCodeSpan(text, index, run);
            index = after == npos ? index + run : after;
            continue;
        }
        if (ch != '\\' || index + 1 >= text.size()) {
            index += 1;
            continue;
        }
        const char open = text[index + 1];
        if (open != '(' && open != '[') {
            // Any other escape, `\\` included, is two bytes of plain Markdown.
            index += 2;
            continue;
        }
        const bool display = open == '[';
        const char closeChar = display ? ']' : ')';
        const std::size_t close = findClose(text, index + 2, open, closeChar);
        // `$$` has no room for a sentinel, so it must sit where the parser reads `$$` as math.
        const bool usable =
            close != npos && !inLinkDestination(text, index) &&
            (!display ||
             ((index == 0 || isAsciiSpaceOrPunct(text[index - 1])) &&
              (close + 2 >= text.size() || isAsciiSpaceOrPunct(text[close + 2]))));
        if (!usable) {
            index += 2;
            continue;
        }
        if (display) {
            text.replace(index, 2, "$$");
            text.replace(close, 2, "$$");
        } else {
            text[index] = kMathSentinel;
            text[index + 1] = '$';
            text[close] = '$';
            text[close + 1] = kMathSentinel;
        }
        edits.push_back({index, open});
        edits.push_back({close, closeChar});
        index = close + 2;
    }
    return edits;
}

void appendWithoutDelimiterEdits(
    std::string& out,
    const std::string& rewritten,
    const std::vector<DelimiterEdit>& edits,
    std::size_t beg,
    std::size_t size,
    bool verbatim
) {
    const std::size_t end = std::min(beg + size, rewritten.size());
    std::size_t cursor = std::min(beg, end);
    // An edit that starts one byte before the range has its second byte in it.
    auto edit = std::lower_bound(
        edits.begin(), edits.end(), cursor == 0 ? 0 : cursor - 1,
        [](const DelimiterEdit& item, std::size_t pos) { return item.pos < pos; }
    );
    for (; edit != edits.end() && edit->pos < end; ++edit) {
        if (edit->pos < cursor) {
            if (verbatim) out += edit->original;
            cursor = std::min(edit->pos + 2, end);
            continue;
        }
        out.append(rewritten, cursor, edit->pos - cursor);
        const bool whole = edit->pos + 2 <= end;
        if (verbatim) {
            out += '\\';
            if (whole) out += edit->original;
        } else if (whole) {
            out += edit->original;
        }
        cursor = std::min(edit->pos + 2, end);
    }
    out.append(rewritten, cursor, end - cursor);
}

} // namespace NitroMarkdown
