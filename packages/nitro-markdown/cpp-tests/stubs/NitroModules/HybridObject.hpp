// Host-test stand-in for nitro-core's HybridObject: same virtual surface, no JSI.
#pragma once
#include <NitroModules/HybridClass.hpp>
#include <cstddef>
#include <memory>

namespace margelo::nitro {

class HybridObject : public std::enable_shared_from_this<HybridObject> {
public:
  struct Class {
    static constexpr const char* name = "HybridObject";
  };

  HybridObject() = default;
  virtual ~HybridObject() = default;
  virtual void dispose() {}

protected:
  virtual size_t getExternalMemorySize() noexcept { return 0; }
  virtual const std::shared_ptr<const HybridClass>& getHybridClass() {
    static const std::shared_ptr<const HybridClass> none;
    return none;
  }
};

} // namespace margelo::nitro
