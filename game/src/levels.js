// levels.js — the six archive wings: maze size, hazards, and palette for each level.
// The exit is always gold/green and the player always amber, whatever the wing's colours,
// so the goal stays findable at a glance in every theme.

export const LEVELS = [
  {
    name: 'Verdigris Archive',
    cols: 23, rows: 17, braid: 0.07,
    gems: 6, oils: 3, traps: 3, sentries: 1, portals: false,
    oilDrain: 0.42, sentrySpeed: 2.35,
    palette: {
      floorA: '#2a463b', floorB: '#233c32', floorLine: '#14241e',
      wallTop: '#37916f', wallSide: '#1c4f3d', wallEdge: '#57b98f', wallSpeck: '#8fd8b4',
      accent: '#5eead4', fog: '#04120d',
    },
  },
  {
    name: 'Ember Vaults',
    cols: 25, rows: 19, braid: 0.09,
    gems: 7, oils: 3, traps: 5, sentries: 2, portals: true,
    oilDrain: 0.5, sentrySpeed: 2.55,
    palette: {
      floorA: '#472e35', floorB: '#3b262d', floorLine: '#22151b',
      wallTop: '#b0563a', wallSide: '#63301f', wallEdge: '#e08a5a', wallSpeck: '#ffc08a',
      accent: '#fb923c', fog: '#160806',
    },
  },
  {
    name: 'Violet Deep',
    cols: 27, rows: 21, braid: 0.1,
    gems: 8, oils: 4, traps: 6, sentries: 2, portals: true,
    oilDrain: 0.55, sentrySpeed: 2.75,
    palette: {
      floorA: '#362e63', floorB: '#2d2654', floorLine: '#191536',
      wallTop: '#6b58bd', wallSide: '#392e73', wallEdge: '#9a86e8', wallSpeck: '#c9bbff',
      accent: '#c084fc', fog: '#0b0724',
    },
  },
  {
    name: 'Gilded Hollow',
    cols: 29, rows: 21, braid: 0.11,
    gems: 9, oils: 4, traps: 8, sentries: 3, portals: true,
    oilDrain: 0.6, sentrySpeed: 2.95,
    palette: {
      floorA: '#474021', floorB: '#3b341b', floorLine: '#211c0f',
      wallTop: '#9d843c', wallSide: '#5a4b20', wallEdge: '#d9bc62', wallSpeck: '#ffe9a3',
      accent: '#facc15', fog: '#141003',
    },
  },
  {
    name: 'Frost Reliquary',
    cols: 31, rows: 23, braid: 0.12,
    gems: 10, oils: 5, traps: 9, sentries: 3, portals: true,
    oilDrain: 0.65, sentrySpeed: 3.1,
    palette: {
      floorA: '#27445e', floorB: '#20394f', floorLine: '#11202f',
      wallTop: '#478cba', wallSide: '#27536f', wallEdge: '#7cc3e8', wallSpeck: '#cdeffd',
      accent: '#67e8f9', fog: '#04101c',
    },
  },
  {
    name: 'Crimson Stacks',
    cols: 33, rows: 25, braid: 0.13,
    gems: 12, oils: 5, traps: 11, sentries: 4, portals: true,
    oilDrain: 0.7, sentrySpeed: 3.3,
    palette: {
      floorA: '#4d2a3d', floorB: '#402232', floorLine: '#25121d',
      wallTop: '#a83f6a', wallSide: '#61223d', wallEdge: '#e06a96', wallSpeck: '#ffb3cd',
      accent: '#fb7185', fog: '#180510',
    },
  },
];

/** Config for a 1-based level number; past the last wing it keeps growing and cycling themes. */
export function levelConfig(levelNumber) {
  const base = LEVELS[(levelNumber - 1) % LEVELS.length];
  const lap = Math.floor((levelNumber - 1) / LEVELS.length);
  if (lap === 0) return { ...base, number: levelNumber };
  return {
    ...base,
    number: levelNumber,
    name: `${base.name} ${'II III IV V'.split(' ')[lap - 1] ?? `+${lap}`}`,
    cols: Math.min(41, base.cols + lap * 2),
    rows: Math.min(25, base.rows + lap * 2),
    gems: base.gems + lap * 2,
    traps: base.traps + lap * 2,
    sentries: Math.min(6, base.sentries + lap),
    oilDrain: base.oilDrain + lap * 0.07,
    sentrySpeed: base.sentrySpeed + lap * 0.15,
  };
}
