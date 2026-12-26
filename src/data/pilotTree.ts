/**
 * Pilot upgrade tree skeleton (Rule 14) ready for full progression expansion.
 */
export interface TalentNode {
  id: string;
  branch: 'offense' | 'defense' | 'mobility';
  nameKey: string;
  descKey: string;
  maxRank: number;
}

export const PILOT_TREE: readonly TalentNode[] = [
  { id: 'off_firepower', branch: 'offense',  nameKey: 'tree.off_firepower', descKey: 'tree.off_firepower.desc', maxRank: 5 },
  { id: 'off_crit',      branch: 'offense',  nameKey: 'tree.off_crit',      descKey: 'tree.off_crit.desc',      maxRank: 5 },
  { id: 'def_hull',      branch: 'defense',  nameKey: 'tree.def_hull',      descKey: 'tree.def_hull.desc',      maxRank: 5 },
  { id: 'def_shield',    branch: 'defense',  nameKey: 'tree.def_shield',    descKey: 'tree.def_shield.desc',    maxRank: 5 },
  { id: 'mob_thrust',    branch: 'mobility', nameKey: 'tree.mob_thrust',    descKey: 'tree.mob_thrust.desc',    maxRank: 5 },
  { id: 'mob_dash',      branch: 'mobility', nameKey: 'tree.mob_dash',      descKey: 'tree.mob_dash.desc',      maxRank: 5 }
];
