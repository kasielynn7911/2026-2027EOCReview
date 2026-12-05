'use strict';

// Add a thumbnail with every new game so both dashboards use the same art.
(() => {
  const base = new URL('./', document.currentScript.src);
  const cards = {
    facts: { title: 'Fact Relay', detail: 'Timed multiplication, division, and integer practice', path: 'facts/', image: 'thumbnails/fact-relay.webp', integratedLevels: true },
    formulas: { title: 'Formula Forge', detail: 'Build formulas · Explain your reasoning', path: 'formulas/', image: 'thumbnails/formula-forge.webp' },
    court: { title: 'Snowcourt Shootout', detail: '10 questions · Solo score', path: 'play.html?game=court', image: 'thumbnails/snowcourt.webp' },
    rescue: { title: 'Operation Whiteout', detail: '9 stations · Team rescue', path: 'play.html?game=rescue', image: 'thumbnails/whiteout.webp' },
    chess: { title: 'Algebra Checkmate', detail: 'Solo or two players', path: 'chess/', image: 'chess/cover.webp' },
    obby: { title: 'Skyline Obby', detail: '3D obstacle course · Up to 4 players', path: 'obby/', image: 'thumbnails/skyline.webp' },
    'midnight-coaster': { title: 'Midnight Coaster Works', detail: 'Build and test a steel coaster · Quadratics', path: 'midnight-coaster/', image: 'midnight-coaster/coaster-photo.webp', integratedLevels: true },
    coaster: { title: 'Roller Coaster Engineer', detail: 'Build and test · 54 quadratic questions', path: 'coaster/', image: 'thumbnails/coaster.webp' },
    flag: { title: 'Capture the Flag', detail: 'Tactical field map', path: 'missions/?game=flag', image: 'thumbnails/mission-flag.webp' },
    escape: { title: 'Escape Room', detail: 'Clues and keypad locks', path: 'missions/?game=escape', image: 'thumbnails/mission-escape.webp' },
    rally: { title: 'Pit Stop Rally', detail: 'Racing lines and tire grip', path: 'missions/?game=rally', image: 'thumbnails/mission-rally.webp' },
    case: { title: 'Case Closed', detail: 'Evidence and deduction', path: 'missions/?game=case', image: 'thumbnails/mission-case.webp' },
    battleship: { title: 'Battleship Review', detail: 'Fleet search and sonar', path: 'missions/?game=battleship', image: 'thumbnails/mission-battleship.webp' },
    vault: { title: 'Vault Breakers', detail: 'Bank points or risk them', path: 'missions/?game=vault', image: 'thumbnails/mission-vault.webp' },
    patient: { title: 'Operation: Patient Ready', detail: 'Fictional patient-care simulator', path: 'missions/?game=patient', image: 'thumbnails/mission-patient.webp' },
    races: { title: 'Class Races', detail: 'Packet and TCT', path: '../tct-formula-game.html', image: 'thumbnails/races.webp' },
  };

  function addContents(element, title, detail, image) {
    if (image) {
      const thumb = document.createElement('img');
      thumb.className = 'activity-thumbnail';
      thumb.src = new URL(image, base).href;
      thumb.alt = '';
      thumb.loading = 'lazy';
      element.append(thumb);
    }
    const text = document.createElement('span');
    text.className = 'activity-tile-label';
    text.append(Object.assign(document.createElement('strong'), { textContent: title }),
      Object.assign(document.createElement('span'), { textContent: detail }));
    element.append(text);
  }

  function linkFor(key, block) {
    const url = new URL(cards[key].path, base);
    url.searchParams.set('block', block);
    return url.href;
  }

  function thumbnailFor(url) {
    return Object.values(cards).find(card => {
      const target = new URL(card.path, base);
      return target.pathname === url.pathname && target.origin === url.origin &&
        target.searchParams.get('game') === url.searchParams.get('game');
    })?.image;
  }

  window.tomcatGameCards = { cards, addContents, linkFor, thumbnailFor };
})();
