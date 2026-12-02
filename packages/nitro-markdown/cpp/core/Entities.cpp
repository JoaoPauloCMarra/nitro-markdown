#include "Entities.hpp"

#include "../nitromd/nitromd_entity.h"

namespace NitroMarkdown {

namespace {

constexpr unsigned kReplacementCharacter = 0xFFFD;

void appendUtf8(std::string& out, unsigned codepoint) {
    const bool surrogate = codepoint >= 0xD800 && codepoint <= 0xDFFF;
    if (codepoint == 0 || codepoint > 0x10FFFF || surrogate) {
        codepoint = kReplacementCharacter;
    }
    if (codepoint < 0x80) {
        out += static_cast<char>(codepoint);
    } else if (codepoint < 0x800) {
        out += static_cast<char>(0xC0 | (codepoint >> 6));
        out += static_cast<char>(0x80 | (codepoint & 0x3F));
    } else if (codepoint < 0x10000) {
        out += static_cast<char>(0xE0 | (codepoint >> 12));
        out += static_cast<char>(0x80 | ((codepoint >> 6) & 0x3F));
        out += static_cast<char>(0x80 | (codepoint & 0x3F));
    } else {
        out += static_cast<char>(0xF0 | (codepoint >> 18));
        out += static_cast<char>(0x80 | ((codepoint >> 12) & 0x3F));
        out += static_cast<char>(0x80 | ((codepoint >> 6) & 0x3F));
        out += static_cast<char>(0x80 | (codepoint & 0x3F));
    }
}

int digitValue(char ch, unsigned base) {
    if (ch >= '0' && ch <= '9') return ch - '0';
    if (base == 16 && ch >= 'a' && ch <= 'f') return ch - 'a' + 10;
    if (base == 16 && ch >= 'A' && ch <= 'F') return ch - 'A' + 10;
    return -1;
}

/** Reads "&#169;" or "&#xA9;". False when the text is not a numeric reference. */
bool readNumericEntity(const char* text, size_t size, unsigned& codepoint) {
    if (size < 4 || text[1] != '#' || text[size - 1] != ';') return false;
    const bool hex = text[2] == 'x' || text[2] == 'X';
    const unsigned base = hex ? 16 : 10;
    const size_t first = hex ? 3 : 2;
    if (first >= size - 1) return false;
    codepoint = 0;
    for (size_t index = first; index < size - 1; index += 1) {
        const int digit = digitValue(text[index], base);
        if (digit < 0) return false;
        // Stay above the Unicode range instead of overflowing on a long number.
        if (codepoint <= 0x10FFFF) codepoint = codepoint * base + static_cast<unsigned>(digit);
    }
    return true;
}

} // namespace

void appendDecodedEntity(std::string& out, const char* text, size_t size) {
    if (size < 3 || text[0] != '&') {
        out.append(text, size);
        return;
    }
    unsigned codepoint = 0;
    if (readNumericEntity(text, size, codepoint)) {
        appendUtf8(out, codepoint);
        return;
    }
    const ENTITY* entity = nitromd_entity_lookup(text, size);
    if (entity == nullptr) {
        out.append(text, size);
        return;
    }
    appendUtf8(out, entity->codepoints[0]);
    if (entity->codepoints[1] != 0) appendUtf8(out, entity->codepoints[1]);
}

} // namespace NitroMarkdown
