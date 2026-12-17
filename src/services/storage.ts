/** Asking the browser to keep this app's data, and remembering when the last backup was made. */

/** Without this a phone that is short of space may clear the app's data. Returns null if unsupported. */
export async function requestPersistence(): Promise<boolean | null> {
  if (!navigator.storage?.persist || !navigator.storage.persisted) return null
  try {
    return (await navigator.storage.persisted()) || (await navigator.storage.persist())
  } catch {
    return null
  }
}

export async function isPersisted(): Promise<boolean | null> {
  try {
    return navigator.storage?.persisted ? await navigator.storage.persisted() : null
  } catch {
    return null
  }
}

const KEY = 'hidrats.lastBackup'

export function lastBackupTime(): number | null {
  try {
    const value = Number(localStorage.getItem(KEY))
    return Number.isFinite(value) && value > 0 ? value : null
  } catch {
    return null
  }
}

export function rememberBackup(time = Date.now()): void {
  try {
    localStorage.setItem(KEY, String(time))
  } catch {
    // Not being able to remember only means the reminder shows again.
  }
}
