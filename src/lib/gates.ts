// SafeFlow's demo stadium and its two rules, from the project's
// server/database.py (the seeded gates) and server/main.py
// (post_reroute_projection): a gate with a constraint is refused, and any
// other is given the minutes until it would be full.

export type Gate = { id: string; side: string; capacity: number; occupancy: number; flow: number; constraint?: string };

export const GATES: Gate[] = [
  { id: "A", side: "North", capacity: 15000, occupancy: 4200, flow: 180 },
  { id: "B", side: "East", capacity: 20000, occupancy: 6800, flow: 210, constraint: "under maintenance" },
  { id: "C", side: "South", capacity: 12000, occupancy: 11500, flow: 35 },
  { id: "D", side: "West", capacity: 18000, occupancy: 3100, flow: 240, constraint: "VIP only" },
];
export const CROWDED = GATES[2];
/** How full a gate is, in percent. */
export const full = (g: Gate) => Math.round((g.occupancy / g.capacity) * 100);

export const project = (from: Gate, to: Gate) => {
  if (to.constraint) return { refused: to.constraint } as const;
  const room = to.capacity - to.occupancy;
  // Flow increases when diverted.
  const inflow = from.flow * 1.5;
  const minutes = room <= 0 ? 0 : Math.round((room / inflow) * 10) / 10;
  return { room, inflow, minutes, safe: minutes >= 15 } as const;
};
