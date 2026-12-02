// Host tests never cross JSI. Generated headers only need these names to exist.
#pragma once
#include <NitroModules/NitroHash.hpp>
#include <stdexcept>
#include <string>

namespace facebook::jsi {
class Runtime;
class Value {
public:
  bool isString() const { return false; }
};
} // namespace facebook::jsi

namespace margelo::nitro {
namespace jsi = facebook::jsi;

template <typename T, typename Enable = void>
struct JSIConverter {
  static T fromJSI(jsi::Runtime&, const jsi::Value&);
  static jsi::Value toJSI(jsi::Runtime&, const T&);
  static bool canConvert(jsi::Runtime&, const jsi::Value&);
};
} // namespace margelo::nitro
