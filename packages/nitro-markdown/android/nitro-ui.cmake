# Included by the NitroUI CLI after it globs cpp/**/*.cpp into the NitroMarkdown target.
# md4c is C, so add it here. The generated autolinking includes the bindings by file name.
target_sources(NitroMarkdown PRIVATE
  "${CMAKE_CURRENT_LIST_DIR}/../cpp/nitromd/nitromd.c"
  "${CMAKE_CURRENT_LIST_DIR}/../cpp/nitromd/nitromd_entity.c"
)
target_include_directories(NitroMarkdown PRIVATE
  "${CMAKE_CURRENT_LIST_DIR}/../cpp/bindings"
  "${CMAKE_CURRENT_LIST_DIR}/../cpp/core"
  "${CMAKE_CURRENT_LIST_DIR}/../cpp/repair"
  "${CMAKE_CURRENT_LIST_DIR}/../cpp/nitromd"
)
