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
  'krampus/tonttu': { room: 'village_street', weakness: 'home', power: 'home', idea: 'Krampus may only take a child outside; Tonttu pulls you over the threshold of the house he keeps and every door locks behind you.' },
  'krampus/cerberus': { room: 'village_street', weakness: 'threshold', power: 'guard', idea: 'Cerberus lies down across the doorway; Krampus cannot cross a guarded threshold.' },
  'la_llorona/death': { room: 'stone_bridge', weakness: 'dawn', power: 'dawn', idea: 'Death flips his hourglass and it is suddenly dawn; La Llorona fades back into the river mist.' },
  'jersey_devil/domovoi': { room: 'forest_cabin', weakness: 'fire', power: 'fire', idea: 'Inside his cabin the Domovoi makes the stove roar; the Jersey Devil flees the firelight.' },
  'jersey_devil/kitsune': { room: 'forest_cabin', weakness: 'fire', power: 'fire', idea: 'Kitsune lights foxfire all along the pine edge; the Jersey Devil cannot land anywhere.' },
  'chupacabra/death': { room: 'barn', weakness: 'dawn', power: 'dawn', idea: 'Death turns his hourglass; the barn fills with sunrise and the Chupacabra bolts.' },
  'chupacabra/domovoi': { room: 'kitchen', weakness: 'fire', power: 'fire', idea: 'The Domovoi flares the stove; the Chupacabra freezes in the light and darts out.' },
  'mummy/golem': { room: 'attic', weakness: 'written_word', power: 'written_word', idea: 'The Golem reads the curse written on the old lid backwards; the Mummy crumbles to sand.' },
  'mummy/domovoi': { room: 'kitchen', weakness: 'fire', power: 'fire', idea: 'Old dry bandages and a roaring stove: the Domovoi wins in his own kitchen.' },
  'strigoi/cerberus': { room: 'hospital_corridor', weakness: 'threshold', power: 'threshold', idea: 'Cerberus guards the ward door; the Vampire was never invited past it.' },
  'el_cuco/kitsune': { room: 'bedroom', weakness: 'light', power: 'light', idea: 'Kitsune fills the room under the bed with foxfire; El Cuco has nowhere dark to hide.' },
  'rougarou/death': { room: 'forest_cabin', weakness: 'counting', power: 'counting', idea: 'Death spills his hourglass sand; the Werewolf has to count every grain until dawn.' },
};
export const matchupOf = (n, s) => MATCHUPS[`${n}/${s}`] ?? null;
