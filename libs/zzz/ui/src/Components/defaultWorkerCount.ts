export function defaultWorkerCount() {
  const cores = navigator.hardwareConcurrency
  // Keep a core free for the UI and avoid excessive copies of the search data.
  return cores ? Math.min(8, Math.max(1, cores - 1)) : 2
}
