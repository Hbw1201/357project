#pragma once
#include <cstdint>
#include <cstdio>
#include <string>

using String = std::string;
enum { LOW = 0, HIGH = 1, OUTPUT = 2, D4 = 2, D5 = 14 };
void digitalWrite(int pin, int level);
void pinMode(int pin, int mode);
inline uint32_t nowMs = 0;
inline uint32_t millis() { return nowMs; }
inline void delay(uint32_t ms) { nowMs += ms; }
inline void configTime(int, int, const char*, const char*, const char*) {}
struct {
  void begin(int) {}
  void println(const char* = "") {}
  void printf(const char*, ...) {}
} Serial;
