<script setup lang="ts">
import { useFacePresence } from '@/stores/facePresence';

const { shouldBlur } = useFacePresence();
</script>

<template>
  <v-app>
    <v-main :style="{ filter: shouldBlur ? 'blur(12px)' : 'none', transition: 'filter 0.3s ease' }">
      <router-view />
    </v-main>
  </v-app>
</template>
