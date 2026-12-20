#pragma once
// ABI v1. Metres, seconds, north/east/up. One world per instance.
#ifdef _WIN32
#define RL extern "C" __declspec(dllexport)
#else
#define RL extern "C" __attribute__((visibility("default")))
#endif
struct Vec { float x,y,z; };
struct Pilot {
  Vec pos, vel, aim;
  float hold, charge, shock, caught, load;
};
struct Match {
  float tick, blue, orange, owner, restart, winner, lastGoal, remaining;
  Vec ball, velocity;
  float length,width,height,goalX,goalZ,goalR;
  Pilot pilots[6];
};
RL Match* arena_reset(unsigned externalMask);
RL void arena_step();
RL void arena_recover(int slot);
RL void arena_forecast(int slot,float seconds,Vec* out);
RL Vec* arena_preview(int slot,float seconds);
