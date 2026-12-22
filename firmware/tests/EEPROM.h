#pragma once
#include "../irrigation/config.h"

struct {
  Cfg stored{};
  unsigned commits = 0;
  void begin(int) {}
  void get(int, Cfg& cfg) { cfg = stored; }
  void put(int, const Cfg& cfg) { stored = cfg; }
  bool commit() { ++commits; return true; }
} EEPROM;
