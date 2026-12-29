import { sumCents } from './money'

export interface ReceiptLine {
  label: string
  amountCents: number
  /** Operator lines are labeled by the cost they recover. */
  costType?: string
}

export interface Receipt {
  id: string
  completedAt: string
  pickupLabel: string
  dropoffLabel: string
  car: string
  quotedTotalCents: number
  /** Unearned return hold, shown as a discount. Zero when nothing was released. */
  holdReleaseCents: number
  /** Extra amount after the ride. Zero when the rider does not tip. */
  tipCents: number
  driverLines: ReceiptLine[]
  operatorLines: ReceiptLine[]
  /** True when this ride used labeled approximate pilot routing. */
  approximateRouting?: boolean
}

export function fareLinesCents(receipt: Receipt): number {
  return (
    sumCents(receipt.driverLines.map((line) => line.amountCents)) +
    sumCents(receipt.operatorLines.map((line) => line.amountCents))
  )
}

export function chargedCents(receipt: Receipt): number {
  return fareLinesCents(receipt) + receipt.tipCents
}

export function receiptSplit(receipt: Receipt): {
  driverShareCents: number
  operatorFeeCents: number
  fareCents: number
  operatorFeeBps: number
  driverShareBps: number
} {
  const driverShareCents = sumCents(receipt.driverLines.map((line) => line.amountCents))
  const operatorFeeCents = sumCents(receipt.operatorLines.map((line) => line.amountCents))
  const fareCents = driverShareCents + operatorFeeCents
  const operatorFeeBps = fareCents === 0 ? 0 : Math.round((operatorFeeCents * 10_000) / fareCents)
  const driverShareBps = fareCents === 0 ? 0 : 10_000 - operatorFeeBps
  return { driverShareCents, operatorFeeCents, fareCents, operatorFeeBps, driverShareBps }
}

export function expectedChargedCents(receipt: Receipt): number {
  return receipt.quotedTotalCents - receipt.holdReleaseCents + receipt.tipCents
}

/** Fare lines equal the quote minus any hold release. The tip is added on top, to the cent. */
export function receiptBalances(receipt: Receipt): boolean {
  if (receipt.holdReleaseCents < 0 || receipt.tipCents < 0) return false
  if (receipt.quotedTotalCents < receipt.holdReleaseCents) return false
  const lines = [...receipt.driverLines, ...receipt.operatorLines]
  if (lines.some((line) => line.amountCents < 0)) return false
  return fareLinesCents(receipt) === receipt.quotedTotalCents - receipt.holdReleaseCents
}

export function buildReceipt(receipt: Receipt): Receipt {
  if (!receiptBalances(receipt)) {
    const delta = fareLinesCents(receipt) - (receipt.quotedTotalCents - receipt.holdReleaseCents)
    throw new Error(`Receipt ${receipt.id} is off by ${delta} cents`)
  }
  return receipt
}
