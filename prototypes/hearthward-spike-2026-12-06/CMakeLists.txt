# PROTOTYPE - NOT FOR PRODUCTION
# Question: Is luring shadow enemies into your own light pools, then fighting them with a lantern and sword, fun on its own?
# Date: 2026-12-06
cmake_minimum_required(VERSION 3.20)
project(hearthward C CXX)
set(CMAKE_CXX_STANDARD 17)
if(NOT CMAKE_BUILD_TYPE)
  set(CMAKE_BUILD_TYPE Release)
endif()

include(FetchContent)
set(BUILD_EXAMPLES OFF CACHE BOOL "" FORCE)
set(BUILD_GAMES OFF CACHE BOOL "" FORCE)
FetchContent_Declare(raylib GIT_REPOSITORY https://github.com/raysan5/raylib.git GIT_TAG 5.5 GIT_SHALLOW TRUE)
FetchContent_MakeAvailable(raylib)

add_executable(hearthward main.cpp)
target_link_libraries(hearthward raylib)
if(APPLE)
  target_link_libraries(hearthward "-framework IOKit" "-framework Cocoa" "-framework OpenGL")
endif()
