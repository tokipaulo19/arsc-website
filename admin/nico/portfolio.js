(() => {
  const root = document.documentElement;
  const tabs = [...document.querySelectorAll('[role="tab"]')];
  const panels = tabs.map(tab => document.getElementById(tab.getAttribute('aria-controls')));
  const tablist = document.querySelector('[role="tablist"]');
  const media = window.matchMedia('(prefers-reduced-motion: reduce)');
  const motionButton = document.querySelector('.motion-choice');
  let chosenCalm = false;
  let calm = media.matches;
  let frame = null;
  let measureNeeded = true;
  let geometry = [];
  const scenes = [...document.querySelectorAll('main > section')];
  const captionIndex = document.querySelector('.scene-index');
  const captionName = document.querySelector('.scene-name');
  const journeyMark = document.querySelector('.journey-mark');
  const portraitScene = document.querySelector('.portrait-scene');
  const progressBar = document.querySelector('.reading-progress span');
  const chapterBar = document.querySelector('.scene-caption i');
  const chapterNames = ['INTRODUCTION', 'MY APPROACH', 'CAPABILITIES', 'SELECTED WORK', 'EXPERIENCE', 'THE TOOLKIT', 'LET’S TALK'];
  let currentChapter = -1;

  // Essential content is always visible. Observers only enhance its entrance.
  if (typeof IntersectionObserver !== 'undefined') {
    const entrances = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        if (!entry.isIntersecting) return;
        entry.target.dataset.arrived = 'true';
        entrances.unobserve(entry.target);
      });
    }, { threshold: 0, rootMargin: '0px 0px -8% 0px' });
    scenes.forEach(scene => entrances.observe(scene));
    root.dataset.film = 'true';
  }

  function selectTab(index, focus = false) {
    tabs.forEach((tab, i) => {
      const selected = i === index;
      tab.setAttribute('aria-selected', String(selected));
      tab.tabIndex = selected ? 0 : -1;
      panels[i].hidden = !selected;
    });
    if (focus) tabs[index].focus();
    document.dispatchEvent(new CustomEvent('nico-work-change', { detail: index }));
    measureNeeded = true;
    queue();
  }
  if (tablist && tabs.length && panels.every(Boolean)) {
    panels.forEach((panel, i) => {
      panel.setAttribute('role', 'tabpanel');
      panel.setAttribute('aria-labelledby', tabs[i].id);
      panel.tabIndex = 0;
    });
    tabs.forEach((tab, index) => {
      tab.addEventListener('click', () => selectTab(index));
      tab.addEventListener('keydown', event => {
        let next;
        if (event.key === 'ArrowRight') next = (index + 1) % tabs.length;
        if (event.key === 'ArrowLeft') next = (index + tabs.length - 1) % tabs.length;
        if (event.key === 'Home') next = 0;
        if (event.key === 'End') next = tabs.length - 1;
        if (next === undefined) return;
        event.preventDefault();
        selectTab(next, true);
      });
    });
    selectTab(0);
    tablist.hidden = false;
  }

  function render() {
    frame = null;
    if (document.hidden) return;
    // Read geometry together, only when content or viewport dimensions change.
    if (measureNeeded) {
      geometry = scenes.map(node => {
        const box = node.getBoundingClientRect();
        return { node, top: box.top + scrollY, height: box.height };
      });
      measureNeeded = false;
    }
    const travel = Math.max(1, document.documentElement.scrollHeight - innerHeight);
    const progress = Math.max(0, Math.min(1, scrollY / travel));
    progressBar?.style.setProperty('transform', `scaleX(${progress.toFixed(4)})`);
    chapterBar?.style.setProperty('transform', `scaleX(${(.25 + progress * .75).toFixed(4)})`);
    const chapter = Math.max(0, geometry.findLastIndex(scene => scene.top <= scrollY + innerHeight * .45));
    if (chapter !== currentChapter) {
      currentChapter = chapter;
      if (captionIndex) captionIndex.textContent = String(chapter + 1).padStart(2, '0');
      if (captionName) captionName.textContent = chapterNames[chapter];
    }
    if (calm || root.dataset.engine === 'motion') return;
    // One continuous background path, never resetting at chapter boundaries.
    journeyMark?.style.setProperty('transform', `translate3d(${(69 - Math.sin(progress * Math.PI * 1.6) * 46).toFixed(2)}vw,${(62 - Math.sin(progress * Math.PI * 2.2) * 30).toFixed(2)}vh,0) translate(-50%,-50%) rotate(${(-18 + progress * 155).toFixed(2)}deg)`);
    const opening = geometry[0];
    const heroProgress = opening ? Math.max(0, Math.min(1, scrollY / opening.height)) : 0;
    portraitScene?.style.setProperty('--hero-travel', heroProgress.toFixed(4));
  }
  function queue() {
    if (frame === null && !document.hidden) frame = requestAnimationFrame(render);
  }
  function setMotion() {
    calm = chosenCalm || media.matches;
    root.dataset.calm = String(calm);
    document.dispatchEvent(new CustomEvent('nico-motion-change', { detail: calm }));
    if (motionButton) {
      motionButton.setAttribute('aria-pressed', String(calm));
      motionButton.textContent = media.matches ? 'Reduced motion' : calm ? 'Motion is off' : 'Less motion';
      motionButton.disabled = media.matches;
      motionButton.hidden = false;
    }
    queue();
  }
  motionButton?.addEventListener('click', () => { chosenCalm = !chosenCalm; setMotion(); });
  media.addEventListener?.('change', setMotion);
  window.addEventListener('scroll', queue, { passive: true });
  window.addEventListener('resize', () => { measureNeeded = true; queue(); }, { passive: true });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && frame !== null) { cancelAnimationFrame(frame); frame = null; }
    else queue();
  });
  if (typeof ResizeObserver !== 'undefined') new ResizeObserver(() => { measureNeeded = true; queue(); }).observe(document.body);
  setMotion();
})();
