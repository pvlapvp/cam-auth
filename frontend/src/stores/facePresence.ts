import { ref } from 'vue';

const BLUR_DELAY_MS = 3000;
const CHECK_INTERVAL_MS = 200;

const shouldBlur = ref(false);
let lostAt: number | null = null;
let interval: ReturnType<typeof setInterval> | null = null;

function startBlurTimer() {
  if (lostAt !== null) return;
  lostAt = Date.now();

  if (interval) clearInterval(interval);
  interval = setInterval(() => {
    if (lostAt && Date.now() - lostAt >= BLUR_DELAY_MS) {
      shouldBlur.value = true;
      clearInterval(interval!);
      interval = null;
    }
  }, CHECK_INTERVAL_MS);
}

function stopBlurTimer() {
  lostAt = null;
  shouldBlur.value = false;
  if (interval) {
    clearInterval(interval);
    interval = null;
  }
}

export function useFacePresence() {
  return { shouldBlur, startBlurTimer, stopBlurTimer };
}
