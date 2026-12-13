const fs = require('fs')

const SAVE_EVERY_MS = 1000

/**
 * json-server writes the whole file for each change, and nobody gets an answer meanwhile:
 * more than a second for a message in the large database. Here, the changes are saved
 * together just after the answers. Returns a function that saves at once, for when the server stops.
 */
module.exports = function saveLater(db, file) {
  let timer

  const saveNow = () => {
    if (!timer) return
    clearTimeout(timer)
    timer = undefined
    // Replaced at once: stopping in the middle of writing would leave an empty file
    fs.writeFileSync(`${file}.tmp`, JSON.stringify(db.getState(), null, 2))
    fs.renameSync(`${file}.tmp`, file)
  }

  db.write = returnValue => {
    timer ??= setTimeout(saveNow, SAVE_EVERY_MS)
    return returnValue
  }
  return saveNow
}
