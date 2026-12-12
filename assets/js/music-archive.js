(() => {
  const search = document.querySelector(".archive-search");
  if (!search) return;

  const input = search.querySelector("input");
  const count = document.querySelector("[data-archive-count]");
  const toolbar = document.querySelector(".archive-tools");
  const navigation = toolbar.querySelector(".archive-years");
  const archive = document.querySelector(".music-archive");
  const normalize = text => text.normalize("NFKC").toLowerCase();
  const years = Array.from(document.querySelectorAll(".archive-year"), section => ({
    section,
    link: document.querySelector(`.archive-years a[href="#${section.id}"]`),
    cards: Array.from(section.querySelectorAll("li"), item => ({
      item,
      title: normalize(item.querySelector(".archive-card-title").textContent)
    }))
  }));
  const total = years.reduce((sum, year) => sum + year.cards.length, 0);
  let active;
  let frame;

  function trackYear() {
    frame = null;
    const visible = years.filter(year => !year.section.hidden);
    const threshold = toolbar.offsetHeight + 2;
    let current = visible[0];
    for (const year of visible) {
      if (year.section.getBoundingClientRect().top > threshold) break;
      current = year;
    }
    if (window.scrollY + window.innerHeight >= document.documentElement.scrollHeight - 1 && window.scrollY > 0) {
      current = visible[visible.length - 1];
    }
    if (current === active) return;
    active?.link.removeAttribute("aria-current");
    active = current;
    if (active) active.link.setAttribute("aria-current", "location");
    alignRule();
  }

  function alignRule() {
    const link = active?.link;
    navigation.style.setProperty("--year-width", (link?.offsetWidth || 0) + "px");
    if (!link) return;
    navigation.style.setProperty("--year-x", link.offsetLeft + "px");
    navigation.style.setProperty("--year-y", link.offsetTop + link.offsetHeight - 3 + "px");
  }

  function measureToolbar() {
    archive.style.setProperty("--tools-height", toolbar.offsetHeight + "px");
    trackYear();
    alignRule();
  }

  function filterVideos() {
    const returnToResults = toolbar.getBoundingClientRect().top <= 0 && document.activeElement === input;
    const terms = normalize(input.value).trim().split(/\s+/).filter(Boolean);
    let matches = 0;
    for (const { section, link, cards } of years) {
      let visible = 0;
      for (const { item, title } of cards) {
        item.hidden = !terms.every(term => title.includes(term));
        if (!item.hidden) visible++;
      }
      section.hidden = link.hidden = visible === 0;
      link.querySelector(".year-count").textContent = visible;
      matches += visible;
    }
    count.textContent = terms.length
      ? (matches ? `${matches} of ${total} videos` : "No matching videos")
      : `${total} videos`;
    if (returnToResults) {
      window.scrollBy({top: archive.getBoundingClientRect().top, behavior: "instant"});
    }
    measureToolbar();
  }

  search.hidden = false;
  window.addEventListener("scroll", () => {
    if (!frame) frame = requestAnimationFrame(trackYear);
  }, {passive: true});
  const resize = new ResizeObserver(measureToolbar);
  resize.observe(toolbar);
  resize.observe(navigation);
  input.addEventListener("input", filterVideos);
  filterVideos();
})();
