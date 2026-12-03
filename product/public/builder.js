'use strict';

const form = document.querySelector('[data-question-builder]');
const list = form.querySelector('[data-question-list]');
const template = form.querySelector('[data-question-template]');
const add = form.querySelector('[data-add-question]');
const count = form.querySelector('[data-question-count]');
const upload = form.querySelector('[data-csv-file]');
const importStatus = form.querySelector('[data-import-status]');
const limit = Number(form.dataset.limit);

function updateQuestions() {
  const questions = [...list.children];
  questions.forEach((question, index) => {
    question.querySelector('[data-number]').textContent = index + 1;
    const remove = question.querySelector('[data-remove-question]');
    remove.hidden = questions.length === 1;
    remove.setAttribute('aria-label', 'Remove question ' + (index + 1));
  });
  add.disabled = questions.length >= limit;
  count.textContent = questions.length + ' / ' + limit + ' questions';
}

add.hidden = false;
upload.closest('label').hidden = false;
add.addEventListener('click', () => {
  list.append(template.content.cloneNode(true));
  updateQuestions();
  list.lastElementChild.querySelector('textarea').focus();
});

list.addEventListener('click', event => {
  const remove = event.target.closest('[data-remove-question]');
  if (!remove || list.children.length === 1) return;
  const question = remove.closest('[data-question-editor]');
  const nearby = question.nextElementSibling || question.previousElementSibling;
  question.remove();
  updateQuestions();
  nearby.querySelector('textarea').focus();
});

upload.addEventListener('change', async () => {
  const file = upload.files[0];
  if (!file) return;
  try {
    if (file.size > 180_000) throw Error('Choose a CSV file under 180 KB.');
    const csv = await file.text();
    if (csv.length > form.elements.csv.maxLength) throw Error('Import up to 60,000 characters at a time.');
    form.elements.csv.value = csv;
    importStatus.textContent = 'CSV loaded. Select Add CSV questions to bring it into the editor.';
  } catch (error) {
    importStatus.textContent = error.message || 'Could not open the CSV file.';
  }
});

updateQuestions();
