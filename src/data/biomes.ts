export interface BiomeDef {
  id: string;
  nameKey: string;
  waterDeep: [number, number, number];
  waterShallow: [number, number, number];
  sand: [number, number, number];
  grassLow: [number, number, number];
  grassHigh: [number, number, number];
  rock: [number, number, number];
  accent: string;
}

export const BIOMES: Record<string, BiomeDef> = {
  emerald: {
    id: 'emerald',
    nameKey: 'biome.emerald',
    waterDeep: [16, 62, 102],
    waterShallow: [34, 124, 152],
    sand: [212, 188, 134],
    grassLow: [76, 132, 68],
    grassHigh: [56, 106, 56],
    rock: [98, 96, 88],
    accent: '#82f09a'
  },
  bronze: {
    id: 'bronze',
    nameKey: 'biome.bronze',
    waterDeep: [24, 68, 94],
    waterShallow: [54, 118, 130],
    sand: [198, 154, 98],
    grassLow: [152, 114, 64],
    grassHigh: [118, 86, 48],
    rock: [92, 82, 74],
    accent: '#f2b862'
  },
  cobalt: {
    id: 'cobalt',
    nameKey: 'biome.cobalt',
    waterDeep: [12, 48, 92],
    waterShallow: [30, 116, 168],
    sand: [218, 204, 158],
    grassLow: [62, 118, 92],
    grassHigh: [46, 92, 74],
    rock: [82, 94, 108],
    accent: '#68d4ff'
  },
  ash: {
    id: 'ash',
    nameKey: 'biome.ash',
    waterDeep: [28, 44, 52],
    waterShallow: [52, 82, 82],
    sand: [132, 124, 106],
    grassLow: [84, 94, 72],
    grassHigh: [64, 70, 56],
    rock: [72, 70, 68],
    accent: '#b4ff6e'
  }
};

export const BIOME_LIST: readonly BiomeDef[] = [
  BIOMES.emerald,
  BIOMES.bronze,
  BIOMES.cobalt,
  BIOMES.ash
];
