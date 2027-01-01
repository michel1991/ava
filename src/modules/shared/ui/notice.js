/** The text to send, with the address of the record. @param {string} text @param {string} path such as '#/incidents/<id>' */
export const noticeFor = (text, path, base = location.href) => `${text}\nOuvrir dans l’appli : ${new URL(path, base).href}`

/** Opens the phone's share sheet. False when this browser has none (always the case over http) or when it failed. */
export async function shareNotice(text, nav = navigator) {
  if (!nav.share) return false
  try {
    await nav.share({ text }) // the link stays in the text: some apps drop a separate `url`
    return true
  } catch (e) {
    return e.name === 'AbortError' // closed by the person: nothing to repair
  }
}

/** False over http, where browsers have no clipboard, or when it is refused. */
export const copyNotice = async (text, nav = navigator) => {
  try {
    await nav.clipboard.writeText(text)
    return true
  } catch {
    return false
  }
}

/** Used without a share sheet. These links also work over http, unlike the clipboard. */
export const noticeLinks = (subject, text) => [
  ['WhatsApp', `https://wa.me/?text=${encodeURIComponent(text)}`],
  ['E-mail', `mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(text)}`],
]
