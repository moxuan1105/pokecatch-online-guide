import { buildTrainingPlan } from './boxTrainingPlan.mjs';

self.onmessage = ({ data }) => {
  try {
    const result = buildTrainingPlan({
      ...data,
      onProgress: progress => self.postMessage({ progress })
    });
    self.postMessage({ result });
  } catch {
    self.postMessage({ error: true });
  }
};
