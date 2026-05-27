<script setup lang="ts">
import { ref, computed, onMounted } from 'vue';
import { useRouter } from 'vue-router';
import { useAuthStore } from '@/stores/auth';
import { useFacePresence } from '@/stores/facePresence';
import { euclideanDistance } from '@/utils/face';
import FaceCamera from '@/components/FaceCamera.vue';

const FACE_THRESHOLD = 0.6;

const router = useRouter();
const authStore = useAuthStore();
const { startBlurTimer, stopBlurTimer } = useFacePresence();

const faceDetected = ref(false);
const noFaceRegistered = ref(false);

function onFaceDetected(descriptor: Float32Array) {
  const stored = authStore.faceDescriptor;
  if (!stored) {
    noFaceRegistered.value = true;
    return;
  }

  const dist = euclideanDistance(Array.from(descriptor), stored);
  if (dist <= FACE_THRESHOLD) {
    faceDetected.value = true;
    noFaceRegistered.value = false;
    stopBlurTimer();
  }
}

function onFaceLost() {
  faceDetected.value = false;
  startBlurTimer();
}

const username = computed(() => authStore.user?.username ?? '');

function handleLogout() {
  stopBlurTimer();
  authStore.logout();
  router.push('/login');
}

function randomData() {
  const names = ['Alice', 'Bob', 'Charlie', 'Diana', 'Eve', 'Frank', 'Grace', 'Henry', 'Iris', 'Jack', 'Kate', 'Leo', 'Mary', 'Nick', 'Olga', 'Paul', 'Quinn', 'Rose', 'Sam', 'Tina'];
  const domains = ['example.com', 'test.org', 'demo.net', 'mail.io'];
  const statuses = ['Active', 'Pending', 'Inactive'];
  return Array.from({ length: 20 }, (_, i) => ({
    id: i + 1,
    name: names[i % names.length],
    email: `${names[i % names.length].toLowerCase()}@${domains[i % domains.length]}`,
    status: statuses[i % statuses.length],
    amount: +(Math.random() * 100000).toFixed(2),
  }));
}

const items = ref(randomData());
const headers = [
  { title: 'ID', key: 'id' },
  { title: 'Name', key: 'name' },
  { title: 'Email', key: 'email' },
  { title: 'Status', key: 'status' },
  { title: 'Amount, $', key: 'amount' },
] as const;

onMounted(async () => {
  if (!authStore.user) {
    await authStore.fetchMe();
  }
  if (!authStore.faceDescriptor) {
    await authStore.fetchDescriptor();
  }
});
</script>

<template>
  <v-app-bar app color="primary">
    <v-app-bar-title>Dashboard</v-app-bar-title>
    <v-spacer />
    <v-chip
      v-if="noFaceRegistered"
      color="warning"
      size="small"
      variant="flat"
      class="mr-3"
    >
      <v-icon start size="small">mdi-alert-circle</v-icon>
      No face registered
    </v-chip>
    <v-chip
      v-else
      :color="faceDetected ? 'success' : 'error'"
      size="small"
      variant="flat"
      class="mr-3"
    >
      <v-icon start size="small">{{ faceDetected ? 'mdi-face-recognition' : 'mdi-face' }}</v-icon>
      {{ faceDetected ? 'Face OK' : 'No Face' }}
    </v-chip>
    <span class="text-body-1 mr-3">{{ username }}</span>
    <v-btn variant="outlined" size="small" @click="handleLogout">
      <v-icon start>mdi-logout</v-icon>
      Sign Out
    </v-btn>
  </v-app-bar>

  <v-main>
    <div class="camera-pip">
      <FaceCamera
        @face-detected="onFaceDetected"
        @face-lost="onFaceLost"
      />
    </div>

    <v-container fluid class="mt-12">
      <v-data-table
        :headers="headers"
        :items="items"
        class="elevation-1"
        items-per-page="10"
      />
    </v-container>
  </v-main>
</template>

<style scoped>
.camera-pip {
  position: fixed;
  top: 72px;
  right: 16px;
  width: 200px;
  z-index: 1000;
  border-radius: 8px;
  overflow: hidden;
  box-shadow: 0 4px 16px rgba(0, 0, 0, 0.35);
}

.camera-pip :deep(.camera-video) {
  max-height: 130px;
}

.camera-pip :deep(.v-chip) {
  display: none;
}
</style>
