/// <reference types="vite/client" />

// WebView2 aborts nested worker script requests to tauri.localhost. Let Vite
// bundle the same script into the coordinator and launch it via a blob URL.
import SearchWorker from './child.mts?worker&inline'

export function spawnSearchWorker() {
  return new SearchWorker()
}
