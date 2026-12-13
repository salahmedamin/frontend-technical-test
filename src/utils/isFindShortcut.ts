interface KeyPress {
  key: string
  ctrlKey: boolean
  metaKey: boolean
  altKey: boolean
  shiftKey: boolean
}

/** Ctrl+F, or Cmd+F on a Mac (where Ctrl+F moves the text cursor). */
export function isFindShortcut({ key, ctrlKey, metaKey, altKey, shiftKey }: KeyPress): boolean {
  const isMac = /mac/i.test(navigator.platform)
  const hasModifier = isMac ? metaKey && !ctrlKey : ctrlKey && !metaKey
  return key.toLowerCase() === 'f' && hasModifier && !altKey && !shiftKey
}
