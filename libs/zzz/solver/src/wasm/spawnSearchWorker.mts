export function spawnSearchWorker() {
  return new Worker(new URL('./child.mts', import.meta.url), { type: 'module' })
}
