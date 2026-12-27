// When a deploy replaces a lazily loaded route bundle, an already-open tab
// can fail to import the old file. Recover only on an explicit Calendar
// navigation, once per document. No account or authentication state is changed.
export function createCalendarRouteRecovery(location, online = () => true) {
  let attempted = false
  return (error, to, from) => {
    if (attempted || to?.name !== 'Calendar' || !from?.matched?.length || !online()) return false
    const message = String(error?.message || error || '')
    if (!/failed to fetch dynamically imported module|importing a module script failed|error loading dynamically imported module|loading chunk [\w-]+ failed|unable to preload css/i.test(message)) return false
    attempted = true
    location.assign('/calendar')
    return true
  }
}
