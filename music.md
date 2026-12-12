---
layout: default
title: Music
permalink: /music/
description: Browse Patrick Li’s public Bilibili video archive by year or find a performance by title.
css:
  - /assets/css/studio/music-archive.css?v=d64ac4a9
js:
  - /assets/js/music-archive.js?v=90517a9a
---

{% assign archive = site.data.bilibili_archive %}
{% assign years = archive.videos | group_by_exp: 'video', 'video.published_on | slice: 0, 4' %}

<header class="page-heading music-heading">
  <h1>Music</h1>
  <nav class="text-links" aria-label="Music channels">
    <a href="{{ site.data.platforms.youtube.url | escape }}">YouTube</a>
    <a href="{{ site.data.platforms.bilibili.url | escape }}">Bilibili</a>
  </nav>
</header>

<section class="catalogue-section music-archive" aria-labelledby="archive-title" data-archive-revision="{{ archive.revision | escape }}">
  <div class="section-line archive-heading">
    <h2 id="archive-title">Video archive</h2>
    <span class="cap" data-archive-count aria-live="polite" aria-atomic="true">{{ archive.videos.size }} videos</span>
  </div>
  {% if years.size > 0 %}
  <div class="archive-tools">
    <nav class="archive-years" aria-label="Jump to year">
      {% for year in years %}
        <a href="#videos-{{ year.name }}">{{ year.name }} <span class="year-count">{{ year.items.size }}</span><span class="visually-hidden"> videos</span></a>
      {% endfor %}
    </nav>
    <label class="archive-search" hidden>
      <span class="visually-hidden">Search video titles</span>
      <input type="search" placeholder="Search video titles" aria-controls="archive-results">
    </label>
  </div>
  <div id="archive-results">
    {% for year in years %}
    <section class="archive-year" id="videos-{{ year.name }}" aria-labelledby="year-{{ year.name }}">
      <h3 id="year-{{ year.name }}">{{ year.name }}</h3>
      <ul class="archive-grid">
        {% for video in year.items %}
        <li>
          <a class="archive-card draw-rule" href="https://www.bilibili.com/video/{{ video.bvid | escape }}/">
            <span class="archive-cover"><img src="{{ video.cover | escape }}@480w.webp" srcset="{{ video.cover | escape }}@480w.webp 480w, {{ video.cover | escape }}@720w.webp 720w" sizes="(max-width: 40rem) 46vw, (max-width: 68rem) 30vw, 22vw" alt="" width="480" height="270" loading="lazy" decoding="async" referrerpolicy="no-referrer"></span>
            <span class="archive-card-title" dir="auto">{{ video.title | escape }}</span>
            <span class="archive-facts"><time datetime="{{ video.published_on }}">{{ video.published_on | replace: '-', '.' }}</time><span>{{ video.duration | escape }}</span></span>
          </a>
        </li>
        {% endfor %}
      </ul>
    </section>
    {% endfor %}
  </div>
  {% endif %}
</section>

{% assign releases = site.music | where_exp: 'item', "item.status != 'Test entry'" | sort: 'date' | reverse %}
{% if releases.size > 0 %}
<section class="catalogue-section">
  <div class="section-line"><h2>Recordings</h2></div>
  {% for item in releases %}
    <p><a href="{{ item.url | relative_url }}">{{ item.title | escape }}</a></p>
  {% endfor %}
</section>
{% endif %}
