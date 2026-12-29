export interface GalleryBackdrop {
  id: string;
  title: string;
  location: string;
  caption: string;
  file: string;
}

// All 11 user-supplied concept/background paintings woven into the title carousel,
// loading cards, codex gallery, location transitions, and horizon vistas.
export const GALLERY_BACKDROPS: GalleryBackdrop[] = [
  {
    id: 'ravenbrook-panorama',
    title: 'Ravenbrook at Golden Hour',
    location: 'Ravenbrook Village',
    caption: 'Smoke curls from thatched roofs beneath the northern peaks as travelers cross into the valley.',
    file: '/assets/backgrounds/ravenbrook-panorama.jpg',
  },
  {
    id: 'mountain-road',
    title: 'Highland Pass of Graypine',
    location: 'Mountain Road',
    caption: 'Worn stone walls and mossy slate roofs cling to the golden valley pass at sunrise.',
    file: '/assets/backgrounds/mountain-road.jpg',
  },
  {
    id: 'stone-bridge-stream',
    title: 'The Old Arch Crossing',
    location: 'Mountain Road',
    caption: 'Sunbeams pierce the mossy canopy above the stone bridge and rushing alpine stream.',
    file: '/assets/backgrounds/stone-bridge-stream.jpg',
  },
  {
    id: 'lantern-bridge',
    title: 'Lanterns Over the Brook',
    location: 'Ravenbrook Approach',
    caption: 'Iron lanterns warm the weathered balustrade leading toward the village square.',
    file: '/assets/backgrounds/lantern-bridge.jpg',
  },
  {
    id: 'ravenbrook-street',
    title: 'The Gilded Trout Lane',
    location: 'Ravenbrook Village',
    caption: 'Timber-framed cottages lean over muddy cobblestones beneath an amber storm sky.',
    file: '/assets/backgrounds/ravenbrook-street.jpg',
  },
  {
    id: 'tavern-interior',
    title: 'Hearth of the Inn',
    location: 'The Gilded Trout Inn',
    caption: 'Candles flicker across dark oak rafters, pewter tankards, and diamond-leaded windows.',
    file: '/assets/backgrounds/tavern-interior.jpg',
  },
  {
    id: 'family-house-interior',
    title: 'The Mercer Upper Chamber',
    location: 'Mercer Homestead',
    caption: 'Steaming stone basin, carved timber beams, and tallow candles lit against the quiet dusk.',
    file: '/assets/backgrounds/family-house-interior.jpg',
  },
  {
    id: 'forest-ruins-arch',
    title: 'Archway of the Forgotten Kings',
    location: 'Dark Forest',
    caption: 'Weathered statues keep silent watch inside an ivy-choked sanctuary deep beneath the pines.',
    file: '/assets/backgrounds/forest-ruins-arch.jpg',
  },
  {
    id: 'dark-forest-gate',
    title: 'The Hollow Gate',
    location: 'Dark Forest',
    caption: 'Cold mist drifts between twisted roots and a broken stone arch guarding the north ridge.',
    file: '/assets/backgrounds/dark-forest-gate.jpg',
  },
  {
    id: 'ancient-ruins-runes',
    title: 'Stone of the Three Runes',
    location: 'Ancient Ruins',
    caption: 'Ember-bright glyphs glow across ancient granite as pale fog coils around the shattered pillars.',
    file: '/assets/backgrounds/ancient-ruins-runes.jpg',
  },
  {
    id: 'mountain-fortress',
    title: 'Watchtower of the Peaks',
    location: 'Northern Ridge',
    caption: 'High above the pines, broken battlements keep vigil against snow-clad alpine giants.',
    file: '/assets/backgrounds/mountain-fortress.jpg',
  },
];

export interface DocumentItem {
  id: string;
  title: string;
  author: string;
  date: string;
  backdrop: string;
  body: string[];
}

export const DOCUMENTS: Record<string, DocumentItem> = {
  opening_letter: {
    id: 'opening_letter',
    title: 'A Sealed Letter from Thomas Mercer',
    author: 'Thomas Mercer, your father',
    date: '14th of Late Autumn',
    backdrop: '/assets/backgrounds/mountain-road.jpg',
    body: [
      'Elias,',
      'If this seal finds your hands unbroken, then the road south proved kinder to you than it did to me. Cross the stone bridge before dusk and look for Elder Rowan near the square well in Ravenbrook.',
      'The chimney of our old house on the eastern knoll has gone cold, yet what I hid behind the northern shelf must not fall into careless keeping. Three stones stand beyond the Dark Forest — Dawn, Ash, and Hearth — and the valley remembers their order.',
      'Bring warmth to the house one last time. Finish the journey I could not.',
      '— Your Father',
    ],
  },
  fathers_journal: {
    id: 'fathers_journal',
    title: 'Hidden Ledger of the Three Stones',
    author: 'Thomas Mercer',
    date: 'Entry XLII — Inside the Secret Study',
    backdrop: '/assets/backgrounds/ancient-ruins-runes.jpg',
    body: [
      'I listened to the bell above the ruins all through the fog. Every time I touched the Hearth stone first, the chamber stayed sealed.',
      'Only the old pilgrim sequence wakes the subterranean vault beneath the arch: first DAWN (ᛟ), then ASH (ᚦ), and last HEARTH (ᚱ).',
      'Should my son ever find the latch behind this oak bookcase, carry the lantern north. Do not fear the blue mist — the torches still wait inside.',
    ],
  },
  inn_notice: {
    id: 'inn_notice',
    title: 'Ravenbrook Notice Board',
    author: 'Elder Rowan',
    date: 'Posted by the Gilded Trout',
    backdrop: '/assets/backgrounds/ravenbrook-street.jpg',
    body: [
      'Travelers are warned that heavy fog settles past the northern mill after sunset.',
      'An abandoned camp was seen glowing near the western fork of the Hollow Pines. Speak with Elder Rowan at the central well or Mara inside the Gilded Trout Inn before venturing beyond the gate.',
    ],
  },
};

export interface DialogueNode {
  speaker: string;
  role: string;
  line: string;
  backdrop: string;
  choices?: Array<{ label: string; next?: string; action?: 'quest_house' | 'quest_ruins' | 'open_letter' | 'close' }>;
}

export const DIALOGUES: Record<string, DialogueNode> = {
  rowan_intro: {
    speaker: 'Elder Rowan',
    role: 'Keeper of Ravenbrook',
    line: 'The valley fog knows a Mercer footstep before the dogs do. You carry your father’s wax seal, Elias — have you read his last letter yet?',
    backdrop: '/assets/backgrounds/ravenbrook-panorama.jpg',
    choices: [
      { label: 'Show me what he left in the village.', next: 'rowan_house', action: 'quest_house' },
      { label: 'Read my father’s letter again.', action: 'open_letter' },
      { label: 'I will look around first.', action: 'close' },
    ],
  },
  rowan_house: {
    speaker: 'Elder Rowan',
    role: 'Keeper of Ravenbrook',
    line: 'The Mercer homestead still waits up the eastern lane past the market stalls. Inside, mind the old bookcase by the hearth — your father worked late behind that wall before he vanished.',
    backdrop: '/assets/backgrounds/ravenbrook-street.jpg',
    choices: [
      { label: 'What lies beyond the northern woods?', next: 'rowan_forest', action: 'quest_ruins' },
      { label: 'Thank you, Rowan.', action: 'close' },
    ],
  },
  rowan_forest: {
    speaker: 'Elder Rowan',
    role: 'Keeper of Ravenbrook',
    line: 'The Dark Forest guards the ruined archway. Three carved pillars rise around the standing stone: Dawn, Ash, and Hearth. Light them in the pilgrim’s order and the chamber below will yield.',
    backdrop: '/assets/backgrounds/ancient-ruins-runes.jpg',
    choices: [{ label: 'I will see it done.', action: 'close' }],
  },
  mara_tavern: {
    speaker: 'Mara',
    role: 'Innkeeper of the Gilded Trout',
    line: 'Warm your boots by the fireplace, traveler. Thomas used to sit right beneath the iron chandelier, sketching old stones on tavern parchment. Ask Rowan at the well if you seek the eastern house key — the latch is unbarred now.',
    backdrop: '/assets/backgrounds/tavern-interior.jpg',
    choices: [
      { label: 'Tell me about the northern ruins.', next: 'rowan_forest', action: 'quest_ruins' },
      { label: 'Thank you for the fire, Mara.', action: 'close' },
    ],
  },
  garrick_smith: {
    speaker: 'Garrick',
    role: 'Village Blacksmith',
    line: 'Ironwork on the stone bridge still holds after forty winters. If you head up into the Hollow Pines, keep your ears sharp for the camp embers off the western trail.',
    backdrop: '/assets/backgrounds/lantern-bridge.jpg',
    choices: [{ label: 'Fair forge to you, Garrick.', action: 'close' }],
  },
};

export interface QuestStep {
  id: string;
  title: string;
  description: string;
  done: boolean;
}

export const INITIAL_QUESTS: QuestStep[] = [
  {
    id: 'read_letter',
    title: 'Read the Opening Letter',
    description: 'Open your father’s sealed letter (Press L or click the parchment icon).',
    done: false,
  },
  {
    id: 'cross_bridge',
    title: 'Cross the Stone Bridge',
    description: 'Follow the Mountain Road north across the lantern bridge into Ravenbrook Village.',
    done: false,
  },
  {
    id: 'speak_rowan',
    title: 'Speak with Elder Rowan',
    description: 'Find Elder Rowan beside the stone well in the village square.',
    done: false,
  },
  {
    id: 'inspect_house',
    title: 'Enter the Mercer House & Find the Hidden Room',
    description: 'Climb the eastern knoll to your family house and pull the bookcase latch inside.',
    done: false,
  },
  {
    id: 'solve_ruins',
    title: 'Awaken the Three Pillars',
    description: 'Journey through the Dark Forest and ignite Dawn (ᛟ), Ash (ᚦ), and Hearth (ᚱ).',
    done: false,
  },
  {
    id: 'claim_relic',
    title: 'Recover the Lantern of Dawn',
    description: 'Claim the ancient relic inside the unsealed chamber altar.',
    done: false,
  },
];
