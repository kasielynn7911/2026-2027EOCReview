'use strict';

// Add a thumbnail with every new game so both dashboards use the same art.
(() => {
  const base = new URL('./', document.currentScript.src);
  const cards = {
    court: { title: 'Snowcourt Shootout', detail: '10 questions · Solo score', path: 'play.html?game=court', image: 'thumbnails/snowcourt.webp' },
    rescue: { title: 'Operation Whiteout', detail: '9 stations · Team rescue', path: 'play.html?game=rescue', image: 'thumbnails/whiteout.webp' },
    chess: { title: 'Algebra Checkmate', detail: 'Solo or two players', path: 'chess/', image: 'chess/cover.webp' },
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
