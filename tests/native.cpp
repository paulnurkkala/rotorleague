#include "../core/arena.h"
static_assert(sizeof(Match)==104*sizeof(float));
int main(){
  auto m=arena_reset(1);
  for(int i=0;i<80000;i++)arena_step();
  return m->tick<75000||m->winner<0;
}
