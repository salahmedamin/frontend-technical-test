/** The API uses seconds, not milliseconds. */
export const nowInSeconds = () => Math.floor(Date.now() / 1000)
