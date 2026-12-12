// Shared constants. Both sim and view import from here; change a value only after telling the other agent.
// Units: metres, seconds, radians. +Y up. X = long axis of the pitch. Team 0 (home) defends x<0 and attacks +x.
export const PITCH = { halfLength: 150, halfWidth: 62, floor: 1.2, ceiling: 62 };   // ellipse; canon 500x180 ft, about doubled
export const HOOPS = [ { z: -9, y: 17 }, { z: 0, y: 22 }, { z: 9, y: 17 } ];          // ring centres
export const HOOP_X = 122;            // home hoops at -HOOP_X, away hoops at +HOOP_X; ring axis = X
export const HOOP_R = 2.3;            // inner radius
export const SCORING_AREA_R = 34;     // radius around (±HOOP_X, 0) on the ground plane
export const BALL = { quaffle: 0.34, bludger: 0.30, snitch: 0.10 };  // radii; the view may exaggerate the snitch
export const SPEED = { cruise: 24, max: 34, boost: 46, snitch: 42, bludger: 38 };
export const TEAMS = {
  emberfell: { name: 'Emberfell', primary: '#7d1520', secondary: '#d8a63c', animal: 'fox' },
  mosswood:  { name: 'Mosswood',  primary: '#17492f', secondary: '#c3c9cc', animal: 'wolf' },
  stormhaven:  { name: 'Stormhaven',  primary: '#1b2b63', secondary: '#b07c45', animal: 'stag' },
  hollowbrook: { name: 'Hollowbrook', primary: '#e2ab2c', secondary: '#231f1c', animal: 'hare' },
};
export const ROLES = ['chaser', 'keeper', 'beater', 'seeker'];
// Each team's 7 players, in id order: 3 chasers, 1 keeper, 2 beaters, 1 seeker. Away ids = home ids + 7.
export const LINEUP = ['chaser', 'chaser', 'chaser', 'keeper', 'beater', 'beater', 'seeker'];
