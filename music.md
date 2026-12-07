---
layout: default
title: Music
permalink: /music/
description: Music and video by Patrick Li, on YouTube and Bilibili.
---

<header class="page-heading">
  <h1>Music</h1>
  <p class="lead">I play guitar and make music in Tokyo. You can find my recordings and videos on these channels.</p>
</header>

<div class="channel-list">
  <a class="channel" href="{{ site.data.platforms.youtube.url }}">
    <h2>YouTube</h2><span>@PatrickYLi</span>
  </a>
  <a class="channel" href="{{ site.data.platforms.bilibili.url }}">
    <h2>Bilibili</h2><span lang="zh">哔哩哔哩</span>
  </a>
</div>

{% assign releases = site.music | where_exp: 'item', "item.status != 'Test entry'" | sort: 'date' | reverse %}
{% if releases.size > 0 %}
<section class="catalogue-section">
  <div class="section-line"><h2>Recordings</h2></div>
  {% for item in releases %}
    <p><a href="{{ item.url | relative_url }}">{{ item.title | escape }}</a></p>
  {% endfor %}
</section>
{% endif %}
