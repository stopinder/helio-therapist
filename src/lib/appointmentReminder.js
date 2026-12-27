export function buildAppointmentReminder(start, timeZone, now=Date.now()) {
  const date=new Date(start)
  if (!Number.isFinite(date.getTime()) || date.getTime() <= now) return null
  const formatted=new Intl.DateTimeFormat('en-GB',{weekday:'long',day:'numeric',month:'long',year:'numeric',hour:'2-digit',minute:'2-digit',timeZoneName:'short',timeZone}).format(date)
  return 'A reminder of your appointment on '+formatted+'. Please let me know if you need to rearrange. Thank you.'
}
