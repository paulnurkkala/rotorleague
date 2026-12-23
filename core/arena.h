#pragma once
// ABI v8. Metres, seconds, north/east/up. One world per instance.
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
struct Bludgeon {
  Vec pos, vel;
  float owner, armed, shooter, fireTick, power;
  Vec origin;
};
struct PilotStats {
  float points, goals, shots, onTarget, saves, knockouts, assists;
};
struct Match {
  float tick, blue, orange, owner, restart, winner, lastGoal, remaining;
  Vec ball, velocity;
  float length,width,height,goalX,goalZ,goalR;
  Pilot pilots[6];
  float stun[6], basher[6]; // remaining ticks, then attacking slot (-1 if none)
  float bump[6];
  Vec facing[6]; // aircraft nose, independent of camera tilt
  float releaseTick, releaseSlot, releasePower;
  Vec releasePos;
  Bludgeon bludgeons[5];
  float respawn[6], killer[6]; // respawn -1 marks a seat outside the selected team size
  float corner;
  float boardInset,boardOffset,boardWidth,boardHeight;
  float knockoutCount[6]; // victim's order among knockouts from the same throw
  PilotStats stats[6];
  float lane[6]; // left -1, center 0, right 1 in each team's flight direction
  float kickoffAge, scorer, assister;
  float countdown, overtime; // frozen kickoff ticks, then sudden-death flag
  Bludgeon midfield; // sixth station, the first five retain their v6 offsets
  Vec starts[6];
  float goalies[2];
  float iceTick,icePilot,iced;
  float mapId; // 0 Summit, 1 Foundry
};
struct Shot { Vec path[30], crossing; float reaches, scores; };
RL Shot* arena_shot(int slot);
RL Vec* arena_aim(int slot);
RL void arena_set_up(int slot,float north,float east,float up);
RL Match* arena_reset(unsigned externalMask);
RL Match* arena_reset_seeded(unsigned externalMask,unsigned seed);
RL Match* arena_reset_teams(unsigned externalMask,unsigned seed,int pilotsPerTeam);
RL Match* arena_reset_drill(); // scripted start positions with live match scoring
RL Match* arena_test_flight();
RL void arena_set_map(int id);
RL const float* arena_obstacles();
RL int arena_obstacle_count();
RL void arena_set_thrust(float scale); // instance setting, retained across kickoffs and drills
RL float arena_thrust();
RL void arena_set_bot_aim(int level); // after reset: 0 relaxed, 1 standard, 2 sharp
RL void arena_set_external(int slot,int enabled); // transfer a live seat between bot and pilot
RL void arena_step();
RL void arena_recover(int slot);
RL void arena_join(int slot); // take over a bot in a live room
RL void arena_forecast(int slot,float seconds,Vec* out);
RL Vec* arena_preview(int slot,float seconds);
