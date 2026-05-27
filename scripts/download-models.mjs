import { copyFileSync, existsSync, mkdirSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const modelsDir = join(__dirname, '..', 'frontend', 'public', 'models');
const srcDir = join(__dirname, '..', 'node_modules', '@vladmandic', 'face-api', 'model');

mkdirSync(modelsDir, { recursive: true });

const files = [
  'age_gender_model-weights_manifest.json',
  'age_gender_model.bin',
  'face_expression_model-weights_manifest.json',
  'face_expression_model.bin',
  'face_landmark_68_model-shard1',
  'face_landmark_68_model-weights_manifest.json',
  'face_landmark_68_model.bin',
  'face_landmark_68_tiny_model-weights_manifest.json',
  'face_landmark_68_tiny_model.bin',
  'face_recognition_model-shard1',
  'face_recognition_model-shard2',
  'face_recognition_model-weights_manifest.json',
  'face_recognition_model.bin',
  'ssd_mobilenetv1_model-weights_manifest.json',
  'ssd_mobilenetv1_model.bin',
  'tiny_face_detector_model-shard1',
  'tiny_face_detector_model-weights_manifest.json',
  'tiny_face_detector_model.bin',
];

for (const name of files) {
  const src = join(srcDir, name);
  const dest = join(modelsDir, name);
  if (!existsSync(src)) {
    console.log(`  [skip] ${name} (not found in @vladmandic/face-api/model)`);
    continue;
  }
  copyFileSync(src, dest);
  console.log(`  [ok] ${name}`);
}

console.log(`\nCopied ${files.length} model files to ${modelsDir}`);
