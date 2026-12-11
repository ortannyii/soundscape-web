<script setup lang="ts">
import { ArrowRight, AudioLines, MoveDown } from '@lucide/vue'
import { shallowRef } from 'vue'
import { RouterLink } from 'vue-router'
import SceneCard from '../components/SceneCard.vue'
import ScenePreview from '../components/ScenePreview.vue'
import { scenes } from '../data/scenes'
import type { ScenePreset } from '../types/scene'

const featuredScene = scenes[0]
const preview = shallowRef<ScenePreset>()
</script>

<template>
  <div class="home-page">
    <section v-if="featuredScene" class="hero" aria-labelledby="home-title">
      <img class="hero__image" :src="featuredScene.cover" alt="" fetchpriority="high" />
      <div class="hero__shade"></div>
      <div class="hero__inner container">
        <div class="hero__content">
          <h1 id="home-title">你的世界，<br /><span>由你创造。</span></h1>
          <p>从一场夜雨、一盏暖灯，或一片森林开始。<br />为学习、工作与休息，选一处自己的声境。</p>
          <RouterLink :to="{ name: 'explore' }" class="primary-button hero__button">
            探索场景 <ArrowRight :size="19" aria-hidden="true" />
          </RouterLink>
        </div>

        <RouterLink
          :to="{ name: 'studio', params: { id: featuredScene.id } }"
          class="hero__scene"
          aria-label="进入午夜都市工作台"
        >
          <span class="hero__scene-icon"><AudioLines :size="18" aria-hidden="true" /></span>
          <span class="hero__scene-text">
            <strong>{{ featuredScene.title }}</strong>
            <span>{{ featuredScene.englishTitle }}</span>
          </span>
        </RouterLink>
        <a class="hero__scroll" href="#featured-scenes" aria-label="滚动到场景精选">
          <MoveDown :size="17" aria-hidden="true" />
        </a>
      </div>
    </section>

    <section id="featured-scenes" class="featured container" aria-labelledby="featured-title">
      <div class="section-heading">
        <h2 id="featured-title">场景精选</h2>
        <RouterLink :to="{ name: 'explore' }" class="text-link">
          浏览全部 <ArrowRight :size="16" aria-hidden="true" />
        </RouterLink>
      </div>
      <div class="scene-grid">
        <SceneCard
          v-for="scene in scenes"
          :key="scene.id"
          :scene="scene"
          @preview="preview = $event"
        />
      </div>
    </section>

    <ScenePreview v-if="preview" :scene="preview" @close="preview = undefined" />
  </div>
</template>
