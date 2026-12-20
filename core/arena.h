#pragma once
// ABI v2. Metres, seconds, north/east/up. One world per instance.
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
  float stun[6], basher[6]; // remaining ticks, then attacking slot (-1 if none)
};
struct Shot { Vec path[30], crossing; float reaches, scores; };
RL Shot* arena_shot(int slot);
RL void arena_set_up(int slot,float north,float east,float up);
RL Match* arena_reset(unsigned externalMask);
RL void arena_step();
RL void arena_recover(int slot);
RL void arena_forecast(int slot,float seconds,Vec* out);
RL Vec* arena_preview(int slot,float seconds);
