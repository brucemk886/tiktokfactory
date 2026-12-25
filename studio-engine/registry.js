// The templates the factory offers. A finished template is one import and one entry; everything else is read from its
// template.json. `number` is the number the owner knows the style by. An entry without `sample` is still being made.
import stickmanStory from './templates/stickman_story/template.json' with { type: 'json' };
import stickmanStorySample from './templates/stickman_story/sample.json' with { type: 'json' };
import dollIcons from './templates/doll_icons/template.json' with { type: 'json' };
import dollIconsSample from './templates/doll_icons/sample.json' with { type: 'json' };
import redSilhouette from './templates/red_silhouette/template.json' with { type: 'json' };
import redSilhouetteSample from './templates/red_silhouette/sample.json' with { type: 'json' };
import emotionAtlas from './templates/emotion_atlas/template.json' with { type: 'json' };
import emotionAtlasSample from './templates/emotion_atlas/sample.json' with { type: 'json' };
import neonLines from './templates/neon_lines/template.json' with { type: 'json' };
import neonLinesSample from './templates/neon_lines/sample.json' with { type: 'json' };
import datingYou from './templates/dating_you/template.json' with { type: 'json' };
import datingYouSample from './templates/dating_you/sample.json' with { type: 'json' };
import colorPersonality from './templates/color_personality/template.json' with { type: 'json' };
import colorPersonalitySample from './templates/color_personality/sample.json' with { type: 'json' };
import wireframeData from './templates/wireframe_data/template.json' with { type: 'json' };
import wireframeDataSample from './templates/wireframe_data/sample.json' with { type: 'json' };
import wineRedFigures from './templates/wine_red_figures/template.json' with { type: 'json' };
import wineRedFiguresSample from './templates/wine_red_figures/sample.json' with { type: 'json' };
import iqLevelList from './templates/iq_level_list/template.json' with { type: 'json' };
import iqLevelListSample from './templates/iq_level_list/sample.json' with { type: 'json' };

/**
 * `sample` is shown to the writing model as the example to follow.
 * `rank` and `tier` (main, trial, paused) follow the plays of hits in each style, counted on 2026-12-24; a paused template can still be filmed.
 * 21 and 22 were chosen by the owner on 2026-12-25 and have no numbers of their own yet, so they stand behind the counted ones on trial.
 */
export const STUDIO_TEMPLATES = Object.freeze([
  { ...stickmanStory, number: 1, rank: 10, tier: 'paused', sample: stickmanStorySample },
  { ...dollIcons, number: 2, rank: 1, tier: 'main', sample: dollIconsSample },
  { ...redSilhouette, number: 3, rank: 7, tier: 'trial', sample: redSilhouetteSample },
  { ...emotionAtlas, number: 4, rank: 3, tier: 'main', sample: emotionAtlasSample },
  { id: 'candy-people', number: 5, code: 'S05', name: '糖果色扁平小人', rank: 11, tier: 'paused' },
  { ...neonLines, number: 8, rank: 4, tier: 'trial', sample: neonLinesSample },
  { ...datingYou, number: 13, rank: 5, tier: 'trial', sample: datingYouSample },
  { ...colorPersonality, number: 14, rank: 2, tier: 'main', sample: colorPersonalitySample },
  { ...wireframeData, number: 18, rank: 6, tier: 'trial', sample: wireframeDataSample },
  { ...wineRedFigures, number: 21, rank: 8, tier: 'trial', sample: wineRedFiguresSample },
  { ...iqLevelList, number: 22, rank: 9, tier: 'trial', sample: iqLevelListSample },
]);
