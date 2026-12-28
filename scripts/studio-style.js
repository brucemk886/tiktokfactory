// Rules for films of one text in several styles, shared by the factory and the drawing program on the PC: every version
// has its own words and pictures, and an account does not repeat its latest openings and metaphors.
import { wordsOf } from './studio-remix.js';
import { plain, spokenWords } from './studio-script.js';

const COMMON = new Set('a an and are as at be but by for from has he her his in into is it its of on or she that the their them they this to up was with you your while who'.split(' '));
const words = (text) => spokenWords(String(text || '').replace(/[-–—/_]/g, ' ')).map(plain);
const MAX_CODE = 150000, REPEATS = 0.2;

/** Seconds that a film may last at most. Up to there it follows its text. */
export const LONGEST = 120;
const AIM = [95, 110], RATE = 3; // Words per second at normal speed, until the voice was measured.

/** How many words a version may have: like its source, but never more than fit into a film. `tries` are earlier texts of the
 * same version, [{ narration, seconds }], whose recording was too long. */
export function versionLength(source, speed = 1, tries = []) {
  const last = tries.at(-1), rate = last ? wordsOf(last.narration).length / last.seconds : RATE * speed;
  const most = Math.floor(LONGEST * rate), length = wordsOf(source).length, condense = Boolean(last) || length > most;
  return { most, condense, aim: condense ? AIM.map((seconds) => Math.round(seconds * rate)) : [Math.round(length * 0.85), Math.min(most, Math.round(length * 1.1))] };
}

/** Why a new version would last too long, or ''. The recording decides later. */
export function lengthProblem(narration, { most, aim }) {
  const count = wordsOf(narration).length;
  return count > most ? `文案有 ${count} 个词，念出来会超过 ${LONGEST / 60} 分钟，请写 ${aim.join(' 到 ')} 个词` : '';
}

/** Whether two short texts, openings or descriptions of a picture, are about the same. */
export function sameIdea(a, b) {
  const [first, second] = [a, b].map(words);
  if (!first.length || !second.length) return false;
  if (first.length >= 5 && second.length >= 5 && first.slice(0, 5).join(' ') === second.slice(0, 5).join(' ')) return true;
  const [left, right] = [first, second].map((list) => new Set(list.filter((word) => !COMMON.has(word))));
  if (!left.size || !right.size) return first.join(' ') === second.join(' ');
  const shared = [...left].filter((word) => right.has(word)).length;
  return shared / (left.size + right.size - shared) >= 0.6;
}

/** Why an opening cannot be used after the ones before it, or ''. */
export function openingProblem(opening, { recent = [], siblings = [] }) {
  const other = siblings.find((text) => sameIdea(opening, text)), used = recent.find((text) => sameIdea(opening, text));
  if (other) return `开头和这篇文案的另一个版本太像：“${other}”`;
  return used ? `开头和这个账号最近用过的太像：“${used}”` : '';
}

/** Checks the pictures of a film against what was shown before. Coverage of the narration is checked by boardProblem. */
export function visualProblem(board, { recent = [], siblings = [] } = {}) {
  const shots = board.shots.map((shot) => String(shot.visual));
  const before = [...recent, ...siblings], seen = before.flatMap((film) => film.visuals);
  const used = before.find((film) => film.visuals.length && sameIdea(shots[0], film.visuals[0]));
  if (used) return `开头画面和《${used.title}》太像：“${used.visuals[0]}”`;
  const repeated = shots.filter((visual) => seen.some((old) => sameIdea(visual, old)));
  if (repeated.length > Math.max(1, shots.length * REPEATS)) return `有 ${repeated.length} 个画面最近用过，要换新的，例如“${repeated[0]}”`;
  const twice = shots.find((visual, i) => shots.slice(0, i).filter((old) => sameIdea(visual, old)).length >= 2);
  return twice ? `同一个画面在片子里用了三次以上：“${twice}”` : '';
}

/** What a drawn film consists of besides the narration: a description of every picture and the program that draws them. */
export function drawingProblem(board) {
  const index = board.shots.findIndex((shot) => words(shot.visual).length < 3 || String(shot.visual).length > 300);
  if (index >= 0) return `第 ${index + 1} 个镜头要用一句英文写明画了什么（visual）`;
  if (typeof board.code !== 'string' || board.code.length < 50) return '缺少画图程序 code';
  return board.code.length > MAX_CODE ? '画图程序 code 太长' : '';
}

/** The part of a writing request that makes a version belong to one style and differ from all others. */
export function versionRules({ telling, recent = [], siblings = [], tries = [], condense = false }) {
  const last = tries.at(-1);
  return [
    `This version is for one channel, which always tells its stories like this: ${telling}`,
    ...(condense ? ['SOURCE is too long for one film. Condense it: keep the hook, the strongest ideas and the ending, and drop the rest instead of rushing through everything. It must be a complete text with a real ending.'] : []),
    ...(last ? [`YOUR LAST TEXT took ${Math.round(last.seconds)} seconds to speak, which is too long. Shorten it to the number of words above: ${JSON.stringify(last.narration)}`] : []),
    ...(siblings.length ? [`OTHER VERSIONS of SOURCE are published by other channels. Yours must not look like one of them: open in another way, use other examples and situations, and put the ideas in another order. ${JSON.stringify(siblings)}`] : []),
    ...(recent.length ? [`OPENINGS that this channel used recently. Begin differently from all of them: ${JSON.stringify(recent)}`] : []),
  ];
}
