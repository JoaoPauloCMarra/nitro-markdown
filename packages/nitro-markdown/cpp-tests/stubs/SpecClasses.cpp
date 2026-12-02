// nitro-core builds these from the JSI prototype; host tests only need the symbols.
#include <NitroMarkdown/HybridMarkdownParserSpec.hpp>
#include <NitroMarkdown/HybridMarkdownSessionSpec.hpp>

namespace margelo::nitro::Markdown {

const std::shared_ptr<const HybridClass>& HybridMarkdownParserSpec::Class::get() {
  static const auto value = std::make_shared<const HybridClass>();
  return value;
}

const std::shared_ptr<const HybridClass>& HybridMarkdownSessionSpec::Class::get() {
  static const auto value = std::make_shared<const HybridClass>();
  return value;
}

} // namespace margelo::nitro::Markdown
