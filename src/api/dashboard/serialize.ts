// Keep all names as plain text. JSON escapes round-trip without changing
// what people see when they view, copy or rename a dashboard.
export function serializeDashboard(value: unknown, indent?: number) {
  return JSON.stringify(value, null, indent).replace(
    /[<>&\u2028\u2029]/g,
    (char) => '\\u' + char.charCodeAt(0).toString(16).padStart(4, '0')
  )
}
