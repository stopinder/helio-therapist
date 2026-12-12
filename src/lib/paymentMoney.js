export function money(amount, currency, major = false) {
  const fmt = new Intl.NumberFormat('en-GB', { style: 'currency', currency })
  const digits = ['isk', 'ugx', 'bhd', 'jod', 'kwd', 'omr', 'tnd'].includes(
    currency,
  )
    ? currency === 'isk' || currency === 'ugx'
      ? 2
      : 3
    : fmt.resolvedOptions().maximumFractionDigits
  return fmt.format(major ? amount : amount / 10 ** digits)
}
