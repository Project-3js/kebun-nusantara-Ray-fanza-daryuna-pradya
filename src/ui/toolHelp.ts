import { COMPOST_SPEEDUP, WATER_SPEEDUP, type ToolId } from '../farming/farming';
import { mark } from '../i18n/i18n';

/** The tools' names (as on their buttons). */
export const TOOL_LABEL: Record<ToolId, string> = { auto: mark('Auto'), hoe: mark('Hoe'), seeds: mark('Seeds'), can: mark('Water'), fertilizer: mark('Compost'), axe: mark('Axe'), sickle: mark('Sickle') };

/**
 * What each tool is for, in a sentence (v1.10). Shown the first time a tool is chosen, on a long
 * press of its button (a hover on a computer), and in the Guide's Controls tab.
 */
export const TOOL_HELP: Record<ToolId, { text: string; n?: number }> = {
  auto: { text: mark('Does the right step where you stand: till, plant, water or harvest. The easiest way to start.') },
  hoe: { text: mark('Tills a grassy plot so it can be planted.') },
  seeds: { text: mark('Plants the seeds you choose in a tilled plot. Tap it again to choose other seeds.') },
  can: { text: mark('Waters a crop: it grows {n}% faster and gives more. Fill the can at the well.'), n: Math.round(WATER_SPEEDUP * 100) },
  fertilizer: { text: mark('Gives a crop compost: it grows {n}% faster and gives more. Buy it at the seed kiosk or make it at the compost bin.'), n: Math.round(COMPOST_SPEEDUP * 100) },
  axe: { text: mark('Chops down a tree: hold the big button. Gives wood for building.') },
  sickle: { text: mark('Clears weeds. Gives fiber.') },
};

/** The hint key that marks a tool's explanation as shown once. */
export const toolHintKey = (id: ToolId): string => `tool:${id}`;
