<script setup lang="ts">
import { ref, watch } from 'vue';
import { useRouter } from 'vue-router';
import { useAuthStore } from '@/stores/auth';
import { useFacePresence } from '@/stores/facePresence';
import FaceCamera from '@/components/FaceCamera.vue';

const router = useRouter();
const authStore = useAuthStore();
const { startBlurTimer, stopBlurTimer } = useFacePresence();

const faceCamera = ref<InstanceType<typeof FaceCamera>>();
const authMethod = ref<'face' | 'password'>('face');
const username = ref('');
const password = ref('');
const errorMessage = ref('');
const busy = ref(false);

watch(authMethod, (val) => {
  if (val === 'password') stopBlurTimer();
});

async function handleFaceLogin() {
  errorMessage.value = '';
  busy.value = true;
  try {
    const descriptor = await faceCamera.value?.captureFace();
    if (!descriptor) {
      errorMessage.value = 'No face detected. Please look directly at the camera.';
      return;
    }
    await authStore.login(Array.from(descriptor));
    router.push('/dashboard');
  } catch (err: any) {
    errorMessage.value = err.message || 'Face not recognized';
  } finally {
    busy.value = false;
  }
}

async function handlePasswordLogin() {
  errorMessage.value = '';
  busy.value = true;
  try {
    await authStore.loginWithPassword(username.value, password.value);
    router.push('/dashboard');
  } catch (err: any) {
    errorMessage.value = err.message || 'Invalid credentials';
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
          <v-card-title class="text-h5 text-center pt-6">Sign In</v-card-title>

          <v-card-text>
            <v-tabs v-model="authMethod" align-tabs="center" class="mb-4">
              <v-tab value="face">
                <v-icon start>mdi-face-recognition</v-icon>
                Face
              </v-tab>
              <v-tab value="password">
                <v-icon start>mdi-lock</v-icon>
                Password
              </v-tab>
            </v-tabs>

            <v-window v-model="authMethod">
              <v-window-item value="face">
                <FaceCamera
                  ref="faceCamera"
                  @face-detected="stopBlurTimer"
                  @face-lost="startBlurTimer"
                />

                <v-btn
                  block
                  color="primary"
                  size="large"
                  class="mt-4"
                  :loading="busy"
                  :disabled="!faceCamera?.modelLoaded"
                  @click="handleFaceLogin"
                >
                  Sign in with Face
                </v-btn>
              </v-window-item>

              <v-window-item value="password">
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
                />
                <v-btn
                  block
                  color="primary"
                  size="large"
                  class="mt-4"
                  :loading="busy"
                  :disabled="!username || !password"
                  @click="handlePasswordLogin"
                >
                  Sign in
                </v-btn>
              </v-window-item>
            </v-window>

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
            <v-btn variant="text" to="/register">
              Don't have an account? Register
            </v-btn>
          </v-card-actions>
        </v-card>
      </v-col>
    </v-row>
  </v-container>
</template>
