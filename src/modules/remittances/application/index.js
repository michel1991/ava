import { makeSendRemittance } from './sendRemittance.js'
import { makeReceiveRemittance } from './receiveRemittance.js'
import { makeCancelRemittance } from './cancelRemittance.js'

/** The driving ports of the module. @param {import('./ports.js').Ports} ports */
export const makeRemittanceUseCases = (ports) => ({
  send: makeSendRemittance(ports),
  receive: makeReceiveRemittance(ports),
  cancel: makeCancelRemittance(ports),
})
