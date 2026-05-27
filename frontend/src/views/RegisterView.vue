<script setup lang="ts">
import { ref } from 'vue';
import { useRouter } from 'vue-router';
import { useAuthStore } from '@/stores/auth';
import { useFacePresence } from '@/stores/facePresence';
import FaceCamera from '@/components/FaceCamera.vue';

const router = useRouter();
const authStore = useAuthStore();
const { startBlurTimer, stopBlurTimer } = useFacePresence();

const faceCamera = ref<InstanceType<typeof FaceCamera>>();
const username = ref('');
const password = ref('');
const confirmPassword = ref('');
const errorMessage = ref('');
const busy = ref(false);
const faceCaptured = ref(false);
const capturedDescriptor = ref<number[] | null>(null);

async function handleCaptureFace() {
  errorMessage.value = '';
  try {
    const descriptor = await faceCamera.value?.captureFace();
    if (!descriptor) {
      errorMessage.value = 'No face detected. Please look directly at the camera.';
      return;
    }
    capturedDescriptor.value = Array.from(descriptor);
    faceCaptured.value = true;
  } catch (err: any) {
    errorMessage.value = err.message || 'Failed to capture face';
  }
}

async function handleRegister() {
  errorMessage.value = '';

  if (!username.value || !password.value) {
    errorMessage.value = 'Please fill in all fields';
    return;
  }

  if (password.value !== confirmPassword.value) {
    errorMessage.value = 'Passwords do not match';
    return;
  }

  if (!capturedDescriptor.value) {
    errorMessage.value = 'Please capture your face first';
    return;
  }

  busy.value = true;
  try {
    await authStore.register(username.value, password.value, capturedDescriptor.value);
    router.push('/dashboard');
  } catch (err: any) {
    errorMessage.value = err.message || 'Registration failed';
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <v-container class="fill-height" fluid>
    <v-row justify="center" align="center" no-gutters>
      <v-col cols="12" sm="8" md="6" lg="4">
        <v-card>
          <v-card-title class="text-h5 text-center pt-6">Create Account</v-card-title>

          <v-card-text>
            <v-text-field
              v-model="username"
              label="Username"
              prepend-inner-icon="mdi-account"
              variant="outlined"
              class="mb-3"
            />

            <v-text-field
              v-model="password"
              label="Password"
              type="password"
              prepend-inner-icon="mdi-lock"
              variant="outlined"
              class="mb-3"
            />

            <v-text-field
              v-model="confirmPassword"
              label="Confirm Password"
              type="password"
              prepend-inner-icon="mdi-lock-check"
              variant="outlined"
              class="mb-4"
            />

            <v-divider class="mb-4" />

            <FaceCamera
              ref="faceCamera"
              @face-detected="stopBlurTimer"
              @face-lost="startBlurTimer"
            />

            <div class="d-flex ga-2 mt-4">
              <v-btn
                :color="faceCaptured ? 'success' : 'primary'"
                size="large"
                :disabled="!faceCamera?.modelLoaded"
                @click="handleCaptureFace"
              >
                <v-icon start>{{ faceCaptured ? 'mdi-check-circle' : 'mdi-camera' }}</v-icon>
                {{ faceCaptured ? 'Face Captured' : 'Capture Face' }}
              </v-btn>

              <v-btn
                color="primary"
                size="large"
                :loading="busy"
                :disabled="!faceCaptured || !username || !password"
                @click="handleRegister"
              >
                Register
              </v-btn>
            </div>

            <v-alert
              v-if="errorMessage"
              type="error"
              variant="tonal"
              density="compact"
              class="mt-4"
              closable
            >
              {{ errorMessage }}
            </v-alert>
          </v-card-text>

          <v-card-actions class="justify-center pb-4">
            <v-btn variant="text" to="/login">
              Already have an account? Sign in
            </v-btn>
          </v-card-actions>
        </v-card>
      </v-col>
    </v-row>
  </v-container>
</template>
