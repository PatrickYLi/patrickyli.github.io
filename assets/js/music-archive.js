(() => {
  const search = document.querySelector(".archive-search");
  if (!search) return;

  const input = search.querySelector("input");
  const count = document.querySelector("[data-archive-count]");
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

  function filterVideos() {
    const terms = normalize(input.value).trim().split(/\s+/).filter(Boolean);
    let matches = 0;
    for (const { section, link, cards } of years) {
      let visible = 0;
      for (const { item, title } of cards) {
        item.hidden = !terms.every(term => title.includes(term));
        if (!item.hidden) visible++;
      }
      section.hidden = link.hidden = visible === 0;
      matches += visible;
    }
    count.textContent = terms.length
      ? (matches ? `${matches} of ${total} videos` : "No matching videos")
      : `${total} videos`;
  }

  search.hidden = false;
  input.addEventListener("input", filterVideos);
  filterVideos();
})();
