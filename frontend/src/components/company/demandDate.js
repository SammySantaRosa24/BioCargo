export const PAST_DEMAND_DATE_MESSAGE = 'Selecione uma data igual ou posterior à data atual.'

export function getTodayInSaoPaulo(date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Sao_Paulo',
    calendar: 'gregory',
    numberingSystem: 'latn',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(date)
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]))
  return `${values.year}-${values.month}-${values.day}`
}

export function getPastDemandDateError(value, today) {
  return value && value < today ? PAST_DEMAND_DATE_MESSAGE : ''
}
