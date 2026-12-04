'use strict';
(() => {
  const active = new WeakMap();
  const element = (tag, text = '') => Object.assign(document.createElement(tag), {textContent: text});
  const button = text => Object.assign(element('button', text), {type: 'button'});
  const normalize = value => String(value).normalize('NFKC').toLowerCase()
    .replace(/−/g, '-').replace(/\s+/g, '').trim();

  function clear(anchor) {
    active.get(anchor)?.remove();
    active.delete(anchor);
  }

  function show(anchor, {solution, prompt, choices = [], answer, hint, example, blocked, rework = false}) {
    clear(anchor);
    const panel = element('section');
    panel.className = 'game-coach';
    const heading = element('h3', 'Here’s how to work it out');
    heading.tabIndex = -1;
    panel.append(heading, element('p', solution || 'Find the key idea in the correct answer. Work from the information in the question and check that each step supports your conclusion.'));
    if (example) panel.append(element('p', 'Worked example: '+example));
    panel.append(element('h3', 'Now you try'), element('p',
      rework ? 'Redo the question from the beginning using the method above.' : 'Use the same idea on this next question.'));
    const hasChoices = choices.length > 1 && choices.includes(answer);
    const canCheck = answer != null;
    const result = element('p');
    result.setAttribute('role', 'status');
    const controls = element('div');
    controls.className = 'game-coach-inputs';
    const isBlocked = () => Boolean(blocked?.() || window.tomcatPlayGate?.blocked());
    const finish = message => {
      result.textContent = message;
      controls.querySelectorAll('button,input,textarea').forEach(control => {control.disabled = true;});
    };
    const check = value => {
      if (isBlocked()) return;
      if (normalize(value) === normalize(answer)) finish('You got it.' + (hint ? ' ' + hint : ''));
      else result.textContent = hint ? 'Try again. ' + hint : 'Try again. Use the worked example to check your steps.';
    };

    if (hasChoices) {
      const group = element('div');
      group.setAttribute('role', 'group');
      group.setAttribute('aria-label', prompt);
      const offset = Math.floor(Math.random() * choices.length);
      for (const choice of [...choices.slice(offset), ...choices.slice(0, offset)]) {
        const option = button(choice);
        option.addEventListener('click', () => check(choice));
        group.append(option);
      }
      controls.append(element('p', prompt), group);
    } else {
      const label = element('label', prompt || 'What step would you take first, and why does it work?');
      const field = element(canCheck ? 'input' : 'textarea');
      field.maxLength = canCheck ? 160 : 500;
      label.append(field);
      const submit = button(canCheck ? 'Check my try' : 'Done practicing');
      submit.addEventListener('click', () => {
        if (isBlocked()) return;
        if (!field.value.trim()) {
          result.textContent = 'Enter your response first.';
          field.focus();
          return;
        }
        if (canCheck) check(field.value);
        else finish('Compare your steps with the worked example above.');
      });
      field.addEventListener('keydown', event => {
        if (event.key === 'Enter' && canCheck) {
          event.preventDefault();
          submit.click();
        }
      });
      controls.append(label, submit);
    }
    panel.append(controls, result);
    active.set(anchor, panel);
    anchor.after(panel);
    heading.focus({preventScroll: true});
  }

  window.GameCoach = {show, clear};
})();
