type Entry<T> = { at: number; value?: T; running?: Promise<T> }

/**
 * One slow query shared by everyone who asks. Younger than `fresh` ms: answered from memory. Younger
 * than `stale` ms: answered from memory while a new result is fetched. Older: waits, together with
 * everyone else who is waiting. Failures are never kept.
 */
export function shared<T>(fresh: number, stale: number, max = 200) {
  const entries = new Map<string, Entry<T>>()
  return (key: string, load: () => Promise<T>): Promise<T> => {
    const entry = entries.get(key) ?? { at: 0 }
    entries.set(key, entry)
    if (entries.size > max) entries.delete(entries.keys().next().value!)
    const age = Date.now() - entry.at
    if (entry.value !== undefined && age < fresh) return Promise.resolve(entry.value)
    entry.running ??= load()
      .then((value) => {
        entry.value = value
        entry.at = Date.now()
        return value
      })
      .finally(() => { entry.running = undefined })
    if (entry.value !== undefined && age < stale) {
      entry.running.catch((e) => console.error('[shared]', key, e))
      return Promise.resolve(entry.value)
    }
    return entry.running
  }
}
