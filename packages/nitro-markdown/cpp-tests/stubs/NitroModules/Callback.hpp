// Host-test stand-in for nitro-core's Callback, native-function case only.
// Like the real type, operator() on a void callback never throws: it reports the
// exception (here to reportedCallbackErrors()) and returns.
#pragma once
#include <exception>
#include <functional>
#include <mutex>
#include <string>
#include <type_traits>
#include <utility>
#include <vector>

namespace margelo::nitro {

inline std::mutex& reportedCallbackErrorsMutex() {
  static std::mutex value;
  return value;
}

inline std::vector<std::string>& reportedCallbackErrorsStorage() {
  static std::vector<std::string> value;
  return value;
}

/** Returns and clears the exceptions that callbacks reported. */
inline std::vector<std::string> takeReportedCallbackErrors() {
  std::lock_guard<std::mutex> lock(reportedCallbackErrorsMutex());
  return std::exchange(reportedCallbackErrorsStorage(), {});
}

template <typename Signature>
class Callback;

template <typename R, typename... Args>
class Callback<R(Args...)> final {
public:
  static Callback make(std::function<R(Args...)> function) { return Callback(std::move(function)); }

  // Tests pass lambdas where production code calls make(); keep that convenience here only.
  template <typename F, typename = std::enable_if_t<std::is_invocable_r_v<R, F, Args...> &&
                                                    !std::is_same_v<std::decay_t<F>, Callback>>>
  Callback(F&& function) : _function(std::forward<F>(function)) {}

  R callSync(Args... args) const { return _function(std::forward<Args>(args)...); }

  void operator()(Args... args) const
    requires std::is_void_v<R>
  {
    try {
      _function(std::forward<Args>(args)...);
    } catch (const std::exception& error) {
      std::lock_guard<std::mutex> lock(reportedCallbackErrorsMutex());
      reportedCallbackErrorsStorage().push_back(error.what());
    } catch (...) {
      std::lock_guard<std::mutex> lock(reportedCallbackErrorsMutex());
      reportedCallbackErrorsStorage().push_back("unknown");
    }
  }

private:
  explicit Callback(std::function<R(Args...)>&& function) : _function(std::move(function)) {}
  std::function<R(Args...)> _function;
};

} // namespace margelo::nitro
