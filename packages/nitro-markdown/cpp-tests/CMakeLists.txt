cmake_minimum_required(VERSION 3.22.1)
project(MD4CParserTest)

set(CMAKE_CXX_STANDARD 20)
set(CMAKE_CXX_STANDARD_REQUIRED ON)
set(CMAKE_C_STANDARD 11)
set(CMAKE_C_STANDARD_REQUIRED ON)

set(PACKAGE_ROOT "${CMAKE_CURRENT_SOURCE_DIR}/..")
set(CPP_ROOT "${PACKAGE_ROOT}/cpp")
set(GENERATED_ROOT "${PACKAGE_ROOT}/nitrogen/generated/shared/c++")

file(GLOB MD4C_SOURCES "${CPP_ROOT}/nitromd/*.c")
file(GLOB CORE_SOURCES "${CPP_ROOT}/core/*.cpp")
file(GLOB BINDING_SOURCES "${CPP_ROOT}/bindings/*.cpp")
file(GLOB REPAIR_SOURCES "${CPP_ROOT}/repair/*.cpp")
# Only the spec destructors: the struct converters need a JSI runtime.
set(GENERATED_SOURCES
    "${GENERATED_ROOT}/HybridMarkdownParserSpec.cpp"
    "${GENERATED_ROOT}/HybridMarkdownSessionSpec.cpp"
    "${CMAKE_CURRENT_SOURCE_DIR}/stubs/SpecClasses.cpp"
)

add_library(MD4CCore STATIC
    ${MD4C_SOURCES}
    ${CORE_SOURCES}
    ${BINDING_SOURCES}
    ${REPAIR_SOURCES}
    ${GENERATED_SOURCES}
)

# The stubs shadow the nitro-core headers that need JSI; NitroHash and NitroDefines come from nitro-core.
target_include_directories(MD4CCore PUBLIC
    "${CMAKE_CURRENT_SOURCE_DIR}/stubs"
    "${NITRO_CORE_INCLUDE}"
    "${CPP_ROOT}/nitromd"
    "${CPP_ROOT}/core"
    "${CPP_ROOT}/bindings"
    "${CPP_ROOT}/repair"
    "${GENERATED_ROOT}/include"
    "${CMAKE_BINARY_DIR}/generated"
)

target_compile_definitions(MD4CCore PRIVATE
    MD4C_USE_UTF8=1
    NITRO_MARKDOWN_TESTING=1
)

add_executable(MD4CParserTest
    NitroMD4CParserTest.cpp
    MarkdownRepairTest.cpp
    RepairReferenceCasesTest.cpp
)

option(NITRO_MARKDOWN_PERF_ASSERTS "Assert wall-clock parse budgets" OFF)
if(NITRO_MARKDOWN_PERF_ASSERTS)
    target_compile_definitions(MD4CParserTest PRIVATE NITRO_MARKDOWN_PERF_ASSERTS=1)
endif()

find_package(Threads REQUIRED)
target_link_libraries(MD4CParserTest PRIVATE MD4CCore Threads::Threads)
target_include_directories(MD4CParserTest PRIVATE "${CMAKE_BINARY_DIR}/generated")
