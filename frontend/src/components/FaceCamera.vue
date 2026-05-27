<script setup lang="ts">
import { ref, onMounted, onUnmounted } from 'vue';
import * as faceapi from '@vladmandic/face-api';

const emit = defineEmits<{
  (e: 'face-detected', descriptor: Float32Array): void;
  (e: 'face-lost'): void;
  (e: 'ready'): void;
}>();

const videoRef = ref<HTMLVideoElement>();
const canvasRef = ref<HTMLCanvasElement>();

const modelLoaded = ref(false);
const error = ref<string | null>(null);
const faceDetected = ref(false);
const loading = ref(true);

let stream: MediaStream | null = null;
let interval: ReturnType<typeof setInterval> | null = null;
let lastDescriptor: Float32Array | null = null;

const MODEL_URL = '/models';

async function loadModels() {
  try {
    await Promise.all([
      faceapi.nets.tinyFaceDetector.loadFromUri(MODEL_URL),
      faceapi.nets.faceLandmark68Net.loadFromUri(MODEL_URL),
      faceapi.nets.faceRecognitionNet.loadFromUri(MODEL_URL),
    ]);
    modelLoaded.value = true;
  } catch (err: any) {
    error.value = `Failed to load face models: ${err.message || err}`;
  }
}

async function startCamera() {
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: 'user', width: 640, height: 480 },
    });
    if (videoRef.value) {
      videoRef.value.srcObject = stream;
    }
  } catch (err: any) {
    error.value = `Camera access denied: ${err.message || err}`;
  }
}

async function detectFace() {
  const video = videoRef.value;
  const canvas = canvasRef.value;
  if (!video || !canvas || !modelLoaded.value) return;

  if (video.readyState < 2) return;

  const result = await faceapi
    .detectSingleFace(video, new faceapi.TinyFaceDetectorOptions())
    .withFaceLandmarks()
    .withFaceDescriptor();

  const displaySize = { width: video.videoWidth, height: video.videoHeight };
  faceapi.matchDimensions(canvas, displaySize);

  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  if (result) {
    const wasDetected = faceDetected.value;
    faceDetected.value = true;
    lastDescriptor = result.descriptor;

    const box = result.detection.box;
    ctx.strokeStyle = '#4CAF50';
    ctx.lineWidth = 2;
    ctx.strokeRect(box.x, box.y, box.width, box.height);

    if (!wasDetected) {
      emit('face-detected', result.descriptor);
    }
  } else {
    if (faceDetected.value) {
      faceDetected.value = false;
      lastDescriptor = null;
      emit('face-lost');
    }
  }
}

async function captureFace(): Promise<Float32Array | null> {
  const video = videoRef.value;
  if (!video || !modelLoaded.value) return null;

  const result = await faceapi
    .detectSingleFace(video, new faceapi.TinyFaceDetectorOptions())
    .withFaceLandmarks()
    .withFaceDescriptor();

  return result?.descriptor ?? null;
}

onMounted(async () => {
  await loadModels();
  if (!error.value) {
    await startCamera();
    loading.value = false;
    emit('ready');
    interval = setInterval(detectFace, 300);
  } else {
    loading.value = false;
  }
});

onUnmounted(() => {
  if (interval) clearInterval(interval);
  if (stream) stream.getTracks().forEach((t) => t.stop());
});

defineExpose({ captureFace, modelLoaded, faceDetected });
</script>

<template>
  <div class="face-camera">
    <div v-if="loading" class="d-flex justify-center pa-6">
      <v-progress-circular indeterminate color="primary" />
    </div>

    <v-alert
      v-if="error"
      type="error"
      density="compact"
      variant="tonal"
      class="mb-2"
    >
      {{ error }}
    </v-alert>

    <div v-show="!loading && !error" class="camera-wrapper">
      <video ref="videoRef" autoplay playsinline muted class="camera-video" />
      <canvas ref="canvasRef" class="camera-overlay" />
    </div>

    <div class="d-flex align-center ga-2 mt-2">
      <v-chip
        v-if="modelLoaded"
        :color="faceDetected ? 'success' : 'warning'"
        size="small"
        variant="tonal"
      >
        <v-icon start size="small">
          {{ faceDetected ? 'mdi-face-recognition' : 'mdi-face' }}
        </v-icon>
        {{ faceDetected ? 'Face detected' : 'No face' }}
      </v-chip>
    </div>
  </div>
</template>

<style scoped>
.camera-wrapper {
  position: relative;
  border-radius: 8px;
  overflow: hidden;
  background: #000;
}

.camera-video {
  display: block;
  width: 100%;
  max-height: 400px;
  object-fit: cover;
}

.camera-overlay {
  position: absolute;
  top: 0;
  left: 0;
  width: 100%;
  height: 100%;
}
</style>
