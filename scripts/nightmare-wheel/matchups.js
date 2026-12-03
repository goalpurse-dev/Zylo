// NIGHTMARE WHEEL: good pairs, precomputed (a hint to the writer; the user's own situation always wins).
// weakness = the nightmare's weak tag used, power = the savior's power tag that uses it.
export const MATCHUPS = {
  'bloody_mary/medusa': { room: 'bathroom', weakness: 'reflection', power: 'sight_gaze', idea: 'Mary only exists in reflections; Medusa looks at the mirror (not at Mary) and Mary meets the stone gaze inside her own glass.' },
  'naekki/tonttu': { room: 'lakeside', weakness: 'iron_steel', power: 'iron_steel', idea: 'Tonttu knows where the old steel axe by the sauna is; he throws it into the lake and the steel binds Näkki under the water.' },
  'rougarou/baba_yaga': { room: 'forest_cabin', weakness: 'counting', power: 'riddle', idea: 'Baba Yaga spills a sack of seeds; the Rougarou must count every one until dawn.' },
  'dullahan/gargoyle': { room: 'stone_bridge', weakness: 'running_water', power: 'running_water', idea: 'The Gargoyle pours a stream of running water across the road; the Dullahan cannot cross it.' },
  'strigoi/domovoi': { room: 'living_room', weakness: 'invitation', power: 'threshold', idea: 'You invited it in; the Domovoi makes the house revoke the invitation and every door throws it out.' },
  'el_cuco/baku': { room: 'bedroom', weakness: 'sleep', power: 'dreams', idea: 'You fall truly asleep; Baku eats El Cuco inside the dream.' },
  'kuchisake_onna/kitsune': { room: 'school_hallway', weakness: 'question', power: 'illusion', idea: 'Kitsune makes copies of you; each answers "you are average" and she freezes, confused.' },
  'bloody_mary/tonttu': { room: 'bedroom', weakness: 'mirror', power: 'home', idea: 'In his own house Tonttu turns every mirror to the wall; Mary has no glass left to step into.' },
  'naekki/medusa': { room: 'lakeside', weakness: 'light', power: 'sight_gaze', idea: 'Medusa looks into the still lake; the surface turns to stone with Näkki locked under it.' },
};
export const matchupOf = (n, s) => MATCHUPS[`${n}/${s}`] ?? null;
