export default function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store')
  res.setHeader('Referrer-Policy', 'no-referrer')
  const { code, state } = req.query
  return res.redirect(
    303,
    '/settings#stripe?' +
      new URLSearchParams({ code: code || '', state: state || '' }),
  )
}
