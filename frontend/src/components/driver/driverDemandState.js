export function hasDriverInterest(status) {
  return ['PENDENTE', 'ACEITO', 'RECUSADO'].includes(status)
}

export function shouldShowInterestButton(status) {
  return !hasDriverInterest(status)
}

export function isDriverServiceInProgress(service) {
  return service.interesseStatus === 'ACEITO' && service.statusDemanda === 'EM_ANDAMENTO'
}
