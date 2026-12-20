#include "../core/arena.h"
static_assert(sizeof(Match)==290*sizeof(float));
int main(){
  auto m=arena_reset(1);
  for(int i=0;i<110000&&m->winner<0;i++)arena_step();
  return m->tick<75000||m->winner<0;
}
