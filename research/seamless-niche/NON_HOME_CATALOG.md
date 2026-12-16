# Premade topics beyond the home (15 candidates)

Written 2026-10-22 for the Gate 2 tuning round.

The facts below are the candidate surprises. Each is checked again by the planner's fact-check (with web search) the first time the topic is made; a saved layout then keeps its checked facts.

"Kit" says what the parts kit can build today:
- **Built**: every part exists;
- **Mostly**: existing parts compose it (a pipe, a tank, a slab);
- **Needs parts**: not buildable yet.

| # | Topic | Setting | The naive hook (the opening object) | Surprise fact (to verify) | Kit |
|---|---|---|---|---|---|
| 1 | **Vending machine** | street | the snack behind the glass | A sensor beam across the drop area checks that something fell; if not, the coil turns again or you get a refund | **Built** (vendingMachine, miniMachines) |
| 2 | **Car wash** | car wash bay | your dirty car rolling in | Many car washes catch the water in tanks under the bay, settle out the dirt and spray it again | **Built** (car, carWash; the tank and pipes exist) |
| 3 | **Traffic light** | street | the red light you wait at | A loop of wire sawn into the road feels your car's metal and tells the light you are there | **Built** (trafficLight with its loop, car) |
| 4 | **Fire hydrant** | street | the short red post | The valve sits deep underground, below the frost line, so the barrel above stays dry and cannot freeze | **Built** (hydrant; the water main is a pipeRun) |
| 5 | **ATM** | street (bank) | the card going into the slot | The cash sits in cassettes inside a heavy safe, and a belt picks the notes one at a time | **Built** (atm) |
| 6 | Gas station tank | street (forecourt) | the pump nozzle | The fuel sits in double-walled tanks underground, with a sensor in the gap between the walls to catch leaks | Mostly (tank, pipes; needs a pump island) |
| 7 | Manhole | street | the round iron cover | It is round so it can never fall through its own hole | Mostly (street, cut, a disc) |
| 8 | Storm drain | street | the grate at the curb | The water goes straight to a river or lake, not to a treatment plant | **Built** (saved layout) |
| 9 | Ice rink | room (arena) | the skate on the ice | Under the ice is a concrete slab full of pipes of very cold brine | Mostly (slab, pipes, flow) |
| 10 | Football field | park | the ball on the grass | The field is crowned in the middle and drains run under the turf | Mostly (gravel, pipes, rain) |
| 11 | Parking sensor | street | the empty parking spot | A small puck in the asphalt senses the car's metal (a magnetometer) and reports the spot as taken | Mostly (car, a puck, the loop rings) |
| 12 | Elevator | building section | the elevator buttons | A counterweight about as heavy as the car plus half its load does most of the lifting | Needs parts (shaft, cab, sheave) |
| 13 | Escalator | building section | the moving stairs | The steps ride on a chain loop and flatten out to go back underneath | Needs parts (truss, steps, chain) |
| 14 | Water tower | park | the tall tank on legs | Its height alone gives the town's taps their pressure | Needs parts (tall legs, tank on top) |
| 15 | Bowling pinsetter | room (alley) | the pins standing in a triangle | A machine behind the pins sweeps, lifts and re-sets all ten in seconds | Needs parts (pinsetter) |

## The top 5, built this round

The vending machine, car wash, traffic light, fire hydrant and ATM:
- they all have a clear naive hook object;
- their surprise sits underground or inside, which fits the cutaway;
- they cover two new settings (the car wash bay, and the street as a bank front).

Their parts are in `scripts/cutaway/proto3d/m2/cityParts.js` (the vending machine in `vending.js`). Looks are in `work/tune/city/`.

The premade list (`supabase/functions/_shared/cutaway/topics.js`) now includes these five:
- the vending machine has a saved layout;
- the other four are premade topics without a saved layout yet: the first video builds and saves one.
