---
layout: default
title: Research
permalink: /work/
image_viewer: true
description: Publications, student lectures and technical guides on atmospheric sulfur chemistry and the PATMO model.
css:
  - /assets/css/studio/publication-cards.css?v=ac1a38b1
---

<header class="page-heading page-heading-compact">
  <h1>Research</h1>
</header>

<section id="publications" class="catalogue-section" aria-labelledby="publications-heading">
  <div class="section-line"><h2 id="publications-heading">Selected publications</h2><a href="{{ site.data.platforms.scholar.url | escape }}">Google Scholar</a></div>
  <ol class="publication-list">
    {% for paper in site.data.publications %}
    <li class="publication draw-rule">
      <span class="pub-year">{{ paper.year }}</span>
      <h3><a href="https://doi.org/{{ paper.doi }}">{{ paper.title | escape }}</a></h3>
      <div class="pub-details">
        <p class="authors">{{ paper.authors | escape | replace: 'Yuanzhe Li', '<strong>Yuanzhe Li</strong>' }}</p>
        <p class="pub-source"><cite>{{ paper.journal | escape }}</cite> <a href="https://doi.org/{{ paper.doi }}">{{ paper.doi }}</a></p>
      </div>
      {% include publication-art.html paper=paper frame="pub-artwork crop" %}
    </li>
    {% endfor %}
  </ol>
</section>

<section class="catalogue-section" aria-labelledby="course-heading">
  <div class="section-line"><h2 id="course-heading">Courses &amp; guides</h2></div>
  <div class="work-list">
    {% assign works = site.work | sort: 'date' %}
    {% for item in works %}{% if item.title %}
    <article>
      {% if item.status %}<p class="cap">{{ item.status | escape }}</p>{% endif %}
      <h3><a href="{{ item.url | relative_url }}">{{ item.title | escape }}</a></h3>
      <p>{{ item.subtitle | escape }}</p>
    </article>
    {% endif %}{% endfor %}
  </div>
</section>
