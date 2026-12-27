import {money} from './paymentMoney.js'
export function buildPaymentReminder(row, linked) {
  if(!linked||row?.status!=='outstanding'||!Number.isInteger(row.amount)||row.amount<=0||!/^([a-z]{3})$/i.test(row.currency||''))return null
  return 'Hello, a gentle reminder that a payment of '+money(row.amount,row.currency)+' is showing as outstanding. If you have already made this payment, please disregard this message. Thank you.'
}
