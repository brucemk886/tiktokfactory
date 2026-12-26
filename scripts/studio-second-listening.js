// What the PC adds to a proofreading task after it has heard the recording once more.
const NEAR = 0.2;

/** Words that the second listening heard where the first one wrote nothing: [{ after, text }]. */
export function heardInPauses(words, heard) {
  const found = [];
  if (!words.length) return found;
  let open = null;
  for (const { text, start, end } of heard) {
    const middle = (start + end) / 2, after = words.findLastIndex((word) => word.start <= middle), before = words[after], next = words[after + 1];
    if ((before && middle <= before.end + NEAR) || (next && middle >= next.start - NEAR)) { open = null; continue; }
    if (open?.after !== after) found.push(open = { after, text: '' });
    open.text = `${open.text} ${text}`.trim();
  }
  return found;
}

export function secondListening({ intro, words = [] }, heard) {
  const pauses = heardInPauses(words, heard).map(({ after, text }) => `${after < 0 ? 'before 0' : `after ${after}:${words[after].text}`} it heard: ${text}`);
  return [intro, heard.map((word) => word.text).join(' '),
    ...(pauses.length ? ['WORDS has a pause at these places, so what the second one heard there was most likely missed. Bring it back with its neighbour, whole and in the right order, also when it is a sentence of its own. Leave out only noise and words that WORDS already has there.', ...pauses] : [])].join('\n');
}
