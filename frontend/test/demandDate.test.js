import test from 'node:test'
import assert from 'node:assert/strict'
import {
  getPastDemandDateError,
  getTodayInSaoPaulo,
  PAST_DEMAND_DATE_MESSAGE,
} from '../src/components/company/demandDate.js'

test('accepts the current date and future transport dates', () => {
  assert.equal(getPastDemandDateError('2026-11-29', '2026-11-29'), '')
  assert.equal(getPastDemandDateError('2026-11-30', '2026-11-29'), '')
})

test('rejects a past transport date with the expected message', () => {
  assert.equal(getPastDemandDateError('2026-11-28', '2026-11-29'), PAST_DEMAND_DATE_MESSAGE)
  assert.equal(PAST_DEMAND_DATE_MESSAGE, 'Selecione uma data igual ou posterior à data atual.')
})

test('uses the America/Sao_Paulo calendar date around UTC midnight', () => {
  assert.equal(getTodayInSaoPaulo(new Date('2026-11-29T02:30:00.000Z')), '2026-11-28')
  assert.equal(getTodayInSaoPaulo(new Date('2026-11-29T03:30:00.000Z')), '2026-11-29')
})
