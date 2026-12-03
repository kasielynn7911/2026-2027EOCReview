import { reviewVariants, extendedReviewVariants } from './review-variants.mjs?v=2';

const variants = [
  reviewVariants(0), reviewVariants(1), reviewVariants(2),
  ...Array.from({ length: 8 }, (_, index) => extendedReviewVariants(index))
];
const memory = new Map();

export function addQuestionVariants(deck, block) {
  const key = 'algebra-question-rotation:' + block;
  let rotation = memory.get(key) || {};
  try { rotation = JSON.parse(localStorage.getItem(key)) || rotation; } catch {}
  const forms = variants.length + 1;
  const result = deck.map(([group, level]) => {
    const slot = group + ':' + level;
    // Start on a fresh form so students who've already played see something new.
    const form = Number.isInteger(rotation[slot]) ? rotation[slot] : 1;
    rotation[slot] = (form + 1) % forms;
    return [group, level, form];
  });
  memory.set(key, rotation);
  try { localStorage.setItem(key, JSON.stringify(rotation)); } catch {}
  return result;
}

export function reviewQuestion(groups, [group, level, form = 0]) {
  return form ? variants[form - 1][group][level] : groups[group][1][level];
}

// Keep the standard and depth while replacing a question that was exposed.
export function replaceReviewForm(groups, slot) {
  const [group, level, form = 0] = slot;
  const previous = reviewQuestion(groups, slot)[0];
  for (let step=1; step<=variants.length; step++) {
    const candidate=[group,level,(form+step)%(variants.length+1)];
    if(reviewQuestion(groups,candidate)[0]!==previous)return candidate;
  }
  return slot;
}
