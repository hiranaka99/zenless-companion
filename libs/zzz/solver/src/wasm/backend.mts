export default function createCoordinator() {
  return new Worker(new URL('./coordinator.mts', import.meta.url), {
    type: 'module',
  })
}
