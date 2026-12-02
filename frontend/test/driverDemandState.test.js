import test from 'node:test'
import assert from 'node:assert/strict'
import {
  hasDriverInterest,
  isDriverServiceInProgress,
  shouldShowInterestButton,
} from '../src/components/driver/driverDemandState.js'
import { mutateAndRefresh } from '../src/utils/refreshAfterMutation.js'
import { statusLabel } from '../src/components/company/demandFormat.js'

test('recognizes pending, accepted and refused driver interests', () => {
  for (const status of ['PENDENTE', 'ACEITO', 'RECUSADO']) assert.equal(hasDriverInterest(status), true)
  assert.equal(hasDriverInterest(undefined), false)
  assert.equal(hasDriverInterest(''), false)
})

test('shows each proposal status and hides the interest action for refused proposals', () => {
  assert.equal(statusLabel('PENDENTE'), 'Pendente')
  assert.equal(statusLabel('ACEITO'), 'Aceito')
  assert.equal(statusLabel('RECUSADO'), 'Recusado')
  assert.equal(shouldShowInterestButton('RECUSADO'), false)
  assert.equal(shouldShowInterestButton('ACEITO'), false)
  assert.equal(shouldShowInterestButton('PENDENTE'), false)
  assert.equal(shouldShowInterestButton(undefined), true)
})

test('identifies an accepted demand in progress as a contracted active service', () => {
  assert.equal(isDriverServiceInProgress({ interesseStatus: 'ACEITO', statusDemanda: 'EM_ANDAMENTO' }), true)
  assert.equal(isDriverServiceInProgress({ interesseStatus: 'ACEITO', statusDemanda: 'FINALIZADA' }), false)
  assert.equal(isDriverServiceInProgress({ interesseStatus: 'PENDENTE', statusDemanda: 'EM_ANDAMENTO' }), false)
})

test('refreshes demand data after a successful company acceptance', async () => {
  let demandStatus = 'ABERTA'
  let displayedStatus
  await mutateAndRefresh(async () => { demandStatus = 'EM_ANDAMENTO' }, async () => { displayedStatus = demandStatus })
  assert.equal(displayedStatus, 'EM_ANDAMENTO')
})

test('refreshes active and history lists after service completion', async () => {
  let active = [{ statusDemanda: 'EM_ANDAMENTO' }]
  let history = []
  let displayedActive
  let displayedHistory
  await mutateAndRefresh(async () => {
    active = []
    history = [{ statusDemanda: 'FINALIZADA' }]
  }, async () => {
    displayedActive = active
    displayedHistory = history
  })
  assert.deepEqual(displayedActive, [])
  assert.equal(displayedHistory[0].statusDemanda, 'FINALIZADA')
})

test('does not refresh when a mutation fails', async () => {
  let refreshed = false
  await assert.rejects(mutateAndRefresh(async () => { throw new Error('mutation failed') }, async () => { refreshed = true }), /mutation failed/)
  assert.equal(refreshed, false)
})
