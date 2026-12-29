type Task = {
  run(signal: AbortSignal): Promise<void>
  wait(reason: 'queued' | 'paused'): void
}

// Keep the running task at the head so an interactive Search can interrupt
// it without losing its place. Wait for abort cleanup before starting another.
const tasks = new Set<Task>()
const searches = new Set<symbol>()
let running: { task: Task; controller: AbortController } | undefined

function drain() {
  if (running || searches.size) return
  const task = tasks.values().next().value
  if (!task) return
  const controller = new AbortController()
  running = { task, controller }
  task.run(controller.signal).finally(() => {
    if (!controller.signal.aborted) tasks.delete(task)
    running = undefined
    drain()
  })
}

export function queueGoalWork(task: Task) {
  tasks.add(task)
  if (searches.size) task.wait('paused')
  else if (running) task.wait('queued')
  else drain()
  return () => {
    tasks.delete(task)
    if (running?.task === task) running.controller.abort()
  }
}

export function setInteractiveSearch(id: symbol, active: boolean) {
  if (active) {
    searches.add(id)
    running?.controller.abort()
    for (const task of tasks) task.wait('paused')
  } else if (searches.delete(id) && !searches.size) {
    for (const task of tasks) task.wait('queued')
    drain()
  }
}
