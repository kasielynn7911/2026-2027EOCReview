export const maxQuestions = 40;
export const letters = ['A', 'B', 'C', 'D'];

export function readQuestionDraft(values) {
  const prompts = values.getAll('prompt');
  const standards = values.getAll('standard');
  const keys = values.getAll('correct');
  const options = letters.map(letter => values.getAll('option-' + letter));
  return prompts.map((prompt, index) => ({
    prompt: prompt.trim(),
    standard: (standards[index] || '').trim(),
    choices: options.map(column => (column[index] || '').trim()),
    correct: keys[index] || '',
  }));
}

export function validateQuestions(draft) {
  if (!draft.length || draft.length > maxQuestions) {
    throw Error('Save between 1 and ' + maxQuestions + ' questions.');
  }
  return draft.map(({ prompt, standard, choices, correct }, index) => {
    const prefix = 'Question ' + (index + 1) + ': ';
    // Preserve the letter of each answer. Only trim unused choices from the end.
    const lastChoice = choices.findLastIndex(Boolean);
    const active = choices.slice(0, lastChoice + 1);
    const key = letters.indexOf(correct.trim().toUpperCase());
    if (!prompt || prompt.length > 500 || standard.length > 80) {
      throw Error(prefix + 'Enter a prompt of up to 500 characters and an optional tag of up to 80 characters.');
    }
    if (active.length < 2 || active.some(choice => !choice || choice.length > 180)) {
      throw Error(prefix + 'Enter 2–4 consecutive choices, up to 180 characters each.');
    }
    if (new Set(active.map(choice => choice.toLowerCase())).size !== active.length) {
      throw Error(prefix + 'Use a different answer for each choice.');
    }
    if (key < 0 || key >= active.length) throw Error(prefix + 'Choose a correct answer from the choices provided.');
    return { prompt, standard, choices: active, correct: key };
  });
}

export function importQuestions(csv) {
  const source = csv.replace(/^\uFEFF/, '').trim();
  const rows = [];
  let row = [];
  // A field is either fully quoted (with doubled quotes) or has no quote characters.
  const field = /(?:"((?:[^"]|"")*)"|([^",\r\n]*))(,|\r\n|\n|\r|$)/y;
  if (!source) throw Error('Choose a CSV file or paste CSV rows first.');
  while (field.lastIndex < source.length) {
    const match = field.exec(source);
    if (!match) throw Error('Check the CSV quotes on row ' + (rows.length + 1) + '.');
    row.push((match[1] === undefined ? match[2] : match[1].replaceAll('""', '"')).trim());
    if (match[3] === ',') {
      if (field.lastIndex === source.length) row.push('');
      continue;
    }
    if (row.some(Boolean)) rows.push(row);
    row = [];
    if (rows.length > maxQuestions + 1) throw Error('Import up to ' + maxQuestions + ' questions at a time.');
  }
  if (row.some(Boolean)) rows.push(row);
  const header = ['prompt', 'a', 'b', 'c', 'd', 'correct', 'standard'];
  if (!rows.length || rows[0].length !== header.length ||
      !header.every((name, index) => name === rows[0][index].toLowerCase())) {
    throw Error('Use this CSV header: prompt,a,b,c,d,correct,standard');
  }
  const draft = rows.slice(1).map((values, index) => {
    if (values.length !== header.length) throw Error('CSV row ' + (index + 2) + ' needs seven columns.');
    const [prompt, a, b, c, d, correct, standard] = values;
    return { prompt, choices: [a, b, c, d], correct: correct.toUpperCase(), standard };
  });
  validateQuestions(draft);
  return draft;
}
