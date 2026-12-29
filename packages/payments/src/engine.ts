import { addDays, type Clock } from './clock.js'
import { PaymentsError } from './errors.js'
import { quotePayoutFee, type PayoutSpeed } from './fees.js'
import { accountId, Ledger } from './ledger.js'
import { assertCents } from './money.js'
import type { PaymentProvider } from './provider.js'
import type {
  AdjustmentRecord,
  AuditRecord,
  BalanceSnapshot,
  ChargeRecord,
  ConnectAccountRecord,
  DisputeRecord,
  HoldRecord,
  PayeeRef,
  PayoutRecord,
  RefundRecord,
  TripPaymentRecord,
  TripRecord,
} from './types.js'

export const DEFAULT_PAYOUT_HOLD_DAYS = 3

export interface PaymentsEngineOptions {
  clock: Clock
  provider: PaymentProvider
  holdDays?: number
}

interface PayeeState {
  instantPayoutEnabled: boolean
  negativeBalanceConsent: boolean
  recoveryDueCents: number
}

/**
 * In-memory payments engine used by tests and the demo. The SQL ledger
 * follows the same rules. Clients never write balances.
 */
export class PaymentsEngine {
  readonly ledger = new Ledger()
  readonly clock: Clock
  readonly provider: PaymentProvider
  holdDays: number
  private seq = 0
  private readonly trips = new Map<string, TripRecord>()
  private readonly charges: ChargeRecord[] = []
  private readonly tripPayments: TripPaymentRecord[] = []
  private readonly holds: HoldRecord[] = []
  private readonly payouts: PayoutRecord[] = []
  private readonly refunds: RefundRecord[] = []
  private readonly disputes: DisputeRecord[] = []
  private readonly adjustments: AdjustmentRecord[] = []
  private readonly audit: AuditRecord[] = []
  private readonly accounts = new Map<string, ConnectAccountRecord>()
  private readonly payees = new Map<string, PayeeState>()
  private readonly keys = new Map<string, string>()

  constructor(options: PaymentsEngineOptions) {
    this.clock = options.clock
    this.provider = options.provider
    this.holdDays = options.holdDays ?? DEFAULT_PAYOUT_HOLD_DAYS
    this.assertHoldDays(this.holdDays)
  }

  setHoldDays(days: number): void {
    this.assertHoldDays(days)
    this.holdDays = days
    this.log('hold_days.set', { days })
  }

  private assertHoldDays(days: number): void {
    if (!Number.isSafeInteger(days) || days < 0) {
      throw new PaymentsError('BAD_HOLD', 'payout hold days must be a non-negative integer')
    }
  }

  private next(prefix: string): string {
    this.seq += 1
    return `${prefix}_${this.seq}`
  }

  private payeeKey(payee: PayeeRef): string {
    return `${payee.kind}:${payee.id}`
  }

  private state(payee: PayeeRef): PayeeState {
    const key = this.payeeKey(payee)
    const existing = this.payees.get(key)
    if (existing) return existing
    const created: PayeeState = { instantPayoutEnabled: false, negativeBalanceConsent: false, recoveryDueCents: 0 }
    this.payees.set(key, created)
    return created
  }

  private log(action: string, detail: Record<string, unknown>): void {
    this.audit.push({
      id: this.next('aud'),
      at: this.clock.now().toISOString(),
      action,
      detail,
    })
  }

  private pendingAccount(payee: PayeeRef): string {
    return accountId('payee_pending', payee.kind, payee.id)
  }

  private availableAccount(payee: PayeeRef): string {
    return accountId('payee_available', payee.kind, payee.id)
  }

  private paidAccount(payee: PayeeRef): string {
    return accountId('payee_paid', payee.kind, payee.id)
  }

  balance(payee: PayeeRef): BalanceSnapshot {
    return {
      payee,
      pendingCents: this.ledger.creditBalance(this.pendingAccount(payee)),
      availableCents: this.ledger.creditBalance(this.availableAccount(payee)),
      paidCents: this.payouts
        .filter((row) => row.payee.kind === payee.kind && row.payee.id === payee.id && row.status === 'paid')
        .reduce((sum, row) => sum + row.netCents, 0),
      recoveryDueCents: this.state(payee).recoveryDueCents,
    }
  }

  snapshot() {
    return {
      trips: [...this.trips.values()],
      charges: [...this.charges],
      tripPayments: [...this.tripPayments],
      holds: this.holds.map((hold) => ({ ...hold })),
      payouts: [...this.payouts],
      refunds: [...this.refunds],
      disputes: this.disputes.map((row) => ({ ...row })),
      adjustments: [...this.adjustments],
      audit: [...this.audit],
      accounts: [...this.accounts.values()],
    }
  }

  payoutHistory(payee: PayeeRef): PayoutRecord[] {
    return this.payouts.filter((row) => row.payee.kind === payee.kind && row.payee.id === payee.id)
  }

  setInstantPayout(payee: PayeeRef, enabled: boolean): void {
    this.state(payee).instantPayoutEnabled = enabled
    this.log('instant_payout.preference', { payee, enabled })
  }

  instantPayoutEnabled(payee: PayeeRef): boolean {
    return this.state(payee).instantPayoutEnabled
  }

  setNegativeBalanceConsent(payee: PayeeRef, consented: boolean): void {
    this.state(payee).negativeBalanceConsent = consented
    this.log('negative_balance.consent', { payee, consented })
  }

  async onboard(payee: PayeeRef, urls: { refreshUrl: string; returnUrl: string }): Promise<ConnectAccountRecord> {
    const key = this.payeeKey(payee)
    const existing = this.accounts.get(key)
    if (existing) return existing
    const link = await this.provider.createOnboardingLink({
      payee,
      refreshUrl: urls.refreshUrl,
      returnUrl: urls.returnUrl,
      idempotencyKey: `onboard:${key}`,
    })
    const record: ConnectAccountRecord = {
      payee,
      provider: this.provider.id,
      providerAccountId: link.accountId,
      onboardingUrl: link.url,
    }
    this.accounts.set(key, record)
    this.log('connect.onboard', { payee, accountId: link.accountId })
    return record
  }

  async settleTrip(input: {
    tripId: string
    riderId: string
    payee: PayeeRef
    collectedCents: number
    operatorFeeCents: number
    pickupLabel: string
    dropoffLabel: string
    idempotencyKey: string
    riderChargeCents?: number
    customerId?: string
    paymentMethodId?: string
    offSession?: boolean
  }): Promise<TripPaymentRecord> {
    const prior = this.keys.get(input.idempotencyKey)
    if (prior) {
      const found = this.tripPayments.find((row) => row.id === prior)
      if (found) return found
    }
    assertCents(input.collectedCents, 'collectedCents', false)
    assertCents(input.operatorFeeCents, 'operatorFeeCents')
    if (input.operatorFeeCents > input.collectedCents) {
      throw new PaymentsError('FEE_ABOVE_FARE', 'the operator fee cannot be larger than the collected fare')
    }
    const riderChargeCents = input.riderChargeCents ?? input.collectedCents
    assertCents(riderChargeCents, 'riderChargeCents')
    await this.onboard(input.payee, {
      refreshUrl: 'https://example.test/refresh',
      returnUrl: 'https://example.test/return',
    })
    let processorChargeId = 'none'
    if (riderChargeCents > 0) {
      const charge = await this.provider.charge({
        amountCents: riderChargeCents,
        riderId: input.riderId,
        tripId: input.tripId,
        idempotencyKey: `${input.idempotencyKey}:charge`,
        paymentMethodId: input.paymentMethodId ?? 'pm_test_engine',
        customerId: input.customerId,
        offSession: input.offSession ?? true,
      })
      processorChargeId = charge.chargeId ?? charge.id
    }
    const payeeCents = input.collectedCents - input.operatorFeeCents
    const recovered = this.takeRecovery(input.payee, payeeCents)
    const heldCents = payeeCents - recovered
    const now = this.clock.now()
    this.trips.set(input.tripId, {
      id: input.tripId,
      riderId: input.riderId,
      payee: input.payee,
      status: 'completed',
      collectedCents: input.collectedCents,
      operatorFeeCents: input.operatorFeeCents,
      completedAt: now.toISOString(),
      pickupLabel: input.pickupLabel,
      dropoffLabel: input.dropoffLabel,
    })
    this.charges.push({
      id: this.next('chg'),
      tripId: input.tripId,
      riderId: input.riderId,
      amountCents: riderChargeCents,
      processorChargeId,
      idempotencyKey: `${input.idempotencyKey}:charge`,
      createdAt: now.toISOString(),
    })
    const lines = [{ account: 'processor_clearing', amountCents: input.collectedCents }]
    if (input.operatorFeeCents > 0) lines.push({ account: 'operator_fee', amountCents: -input.operatorFeeCents })
    if (heldCents > 0) lines.push({ account: this.pendingAccount(input.payee), amountCents: -heldCents })
    if (recovered > 0) lines.push({ account: 'operator_loss', amountCents: -recovered })
    this.ledger.post({
      idempotencyKey: `${input.idempotencyKey}:ledger`,
      kind: 'trip_payment',
      occurredAt: now,
      memo: `Trip ${input.tripId}. Operator fee ${input.operatorFeeCents} and ${input.payee.kind} share ${payeeCents}.`,
      lines,
    })
    let holdId: string | null = null
    if (heldCents > 0) {
      const hold: HoldRecord = {
        id: this.next('hld'),
        tripId: input.tripId,
        payee: input.payee,
        amountCents: heldCents,
        remainingCents: heldCents,
        releasedCents: 0,
        paidOutCents: 0,
        releaseAt: addDays(now, this.holdDays).toISOString(),
        releasedAt: null,
        frozen: false,
        createdAt: now.toISOString(),
      }
      this.holds.push(hold)
      holdId = hold.id
    }
    const payment: TripPaymentRecord = {
      id: this.next('tpm'),
      tripId: input.tripId,
      payee: input.payee,
      collectedCents: input.collectedCents,
      operatorFeeCents: input.operatorFeeCents,
      payeeCents: heldCents,
      riderChargeCents,
      holdId,
      paidOutCents: 0,
      processorChargeId,
      processorTransferId: null,
      idempotencyKey: input.idempotencyKey,
      createdAt: now.toISOString(),
    }
    this.tripPayments.push(payment)
    this.keys.set(input.idempotencyKey, payment.id)
    this.log('trip.settled', {
      tripId: input.tripId,
      payee: input.payee,
      collectedCents: input.collectedCents,
      operatorFeeCents: input.operatorFeeCents,
      driverOrFleetShareCents: payeeCents,
      recoveredCents: recovered,
      riderChargeCents,
    })
    return payment
  }

  /**
   * AV breakdown: the rider pays nothing. The original fleet is paid nothing
   * for the broken trip. The fleet pays the replacement fare.
   */
  async settleBreakdown(input: {
    originalTripId: string
    replacementTripId: string
    riderId: string
    fleet: PayeeRef
    replacementPayee: PayeeRef
    replacementFareCents: number
    replacementOperatorFeeCents: number
    pickupLabel: string
    dropoffLabel: string
    idempotencyKey: string
  }): Promise<{ original: TripPaymentRecord; replacement: TripPaymentRecord }> {
    if (input.fleet.kind !== 'fleet') {
      throw new PaymentsError('BAD_PAYEE', 'a breakdown replacement is recorded against a fleet')
    }
    const priorOriginal = this.tripPayments.find((row) => row.idempotencyKey === `${input.idempotencyKey}:original`)
    const priorReplacement = this.tripPayments.find((row) => row.idempotencyKey === `${input.idempotencyKey}:replacement`)
    if (priorOriginal && priorReplacement) return { original: priorOriginal, replacement: priorReplacement }
    assertCents(input.replacementFareCents, 'replacementFareCents', false)
    assertCents(input.replacementOperatorFeeCents, 'replacementOperatorFeeCents')
    const now = this.clock.now()
    this.trips.set(input.originalTripId, {
      id: input.originalTripId,
      riderId: input.riderId,
      payee: input.fleet,
      status: 'breakdown',
      collectedCents: 0,
      operatorFeeCents: 0,
      completedAt: now.toISOString(),
      pickupLabel: input.pickupLabel,
      dropoffLabel: input.dropoffLabel,
    })
    const original: TripPaymentRecord = {
      id: this.next('tpm'),
      tripId: input.originalTripId,
      payee: input.fleet,
      collectedCents: 0,
      operatorFeeCents: 0,
      payeeCents: 0,
      riderChargeCents: 0,
      holdId: null,
      paidOutCents: 0,
      processorChargeId: 'none',
      processorTransferId: null,
      idempotencyKey: `${input.idempotencyKey}:original`,
      createdAt: now.toISOString(),
    }
    this.tripPayments.push(original)
    this.fundFromFleet(input.fleet, input.replacementFareCents, `${input.idempotencyKey}:fleet-funds`)
    const replacement = await this.settleTrip({
      tripId: input.replacementTripId,
      riderId: input.riderId,
      payee: input.replacementPayee,
      collectedCents: input.replacementFareCents,
      operatorFeeCents: input.replacementOperatorFeeCents,
      pickupLabel: input.pickupLabel,
      dropoffLabel: input.dropoffLabel,
      idempotencyKey: `${input.idempotencyKey}:replacement`,
      riderChargeCents: 0,
    })
    this.log('breakdown.settled', {
      originalTripId: input.originalTripId,
      replacementTripId: input.replacementTripId,
      fleet: input.fleet,
      replacementFareCents: input.replacementFareCents,
      riderChargeCents: 0,
    })
    return { original, replacement }
  }

  private fundFromFleet(fleet: PayeeRef, amountCents: number, idempotencyKey: string): void {
    const available = Math.max(0, this.balance(fleet).availableCents)
    const pending = Math.max(0, this.balance(fleet).pendingCents)
    const fromAvailable = Math.min(available, amountCents)
    const fromPending = Math.min(pending, amountCents - fromAvailable)
    const shortfall = amountCents - fromAvailable - fromPending
    const lines: { account: string; amountCents: number }[] = []
    if (fromAvailable > 0) lines.push({ account: this.availableAccount(fleet), amountCents: fromAvailable })
    if (fromPending > 0) {
      lines.push({ account: this.pendingAccount(fleet), amountCents: fromPending })
      this.reduceHolds(fleet, fromPending)
    }
    if (shortfall > 0) {
      if (this.state(fleet).negativeBalanceConsent) {
        lines.push({ account: this.availableAccount(fleet), amountCents: shortfall })
      } else {
        this.state(fleet).recoveryDueCents += shortfall
        lines.push({ account: 'operator_loss', amountCents: shortfall })
      }
    }
    lines.push({ account: accountId('fleet_replacement', fleet.kind, fleet.id), amountCents: -amountCents })
    this.ledger.post({
      idempotencyKey,
      kind: 'breakdown_fleet_pays',
      occurredAt: this.clock.now(),
      memo: 'The fleet pays the replacement ride. The rider is charged nothing.',
      lines,
    })
    this.log('breakdown.fleet_pays', { fleet, amountCents, fromAvailable, fromPending, shortfall })
  }

  private reduceHolds(payee: PayeeRef, amountCents: number): void {
    let left = amountCents
    for (const hold of this.holds) {
      if (left <= 0) break
      if (hold.payee.kind !== payee.kind || hold.payee.id !== payee.id || hold.releasedAt) continue
      const take = Math.min(hold.remainingCents, left)
      hold.remainingCents -= take
      left -= take
    }
  }

  async releaseDueHolds(now = this.clock.now()): Promise<HoldRecord[]> {
    const released: HoldRecord[] = []
    for (const hold of this.holds) {
      if (hold.releasedAt || hold.frozen || hold.remainingCents <= 0) continue
      if (new Date(hold.releaseAt).getTime() > now.getTime()) continue
      const amount = hold.remainingCents
      const payment = this.tripPayments.find((row) => row.tripId === hold.tripId)
      if (payment && amount > 0) {
        const transfer = await this.provider.transfer({
          payee: hold.payee,
          amountCents: amount,
          tripId: hold.tripId,
          idempotencyKey: `release-transfer:${hold.id}`,
          sourceTransaction: payment.processorChargeId === 'none' ? undefined : payment.processorChargeId,
          transferGroup: hold.tripId,
        })
        payment.processorTransferId = transfer.id
      }
      this.ledger.post({
        idempotencyKey: `release:${hold.id}:${amount}`,
        kind: 'hold_release',
        occurredAt: now,
        memo: `Hold ${hold.id} released after the payout hold.`,
        lines: [
          { account: this.pendingAccount(hold.payee), amountCents: amount },
          { account: this.availableAccount(hold.payee), amountCents: -amount },
        ],
      })
      hold.releasedCents = amount
      hold.remainingCents = 0
      hold.releasedAt = now.toISOString()
      released.push({ ...hold })
      this.log('hold.released', { holdId: hold.id, amountCents: amount, payee: hold.payee })
    }
    return released
  }

  quotePayout(payee: PayeeRef, amountCents: number, speed: PayoutSpeed) {
    this.assertPayoutAllowed(payee, amountCents, speed)
    return quotePayoutFee(amountCents, speed)
  }

  private openDisputeFreezes(payee: PayeeRef): boolean {
    return this.disputes.some(
      (row) =>
        row.payee.kind === payee.kind &&
        row.payee.id === payee.id &&
        (row.status === 'open' || row.status === 'appealed'),
    )
  }

  private assertPayoutAllowed(payee: PayeeRef, amountCents: number, speed: PayoutSpeed): void {
    assertCents(amountCents, 'amountCents', false)
    if (this.openDisputeFreezes(payee)) {
      throw new PaymentsError('DISPUTE_HOLD', 'an open dispute blocks payout until it is decided')
    }
    const available = this.balance(payee).availableCents
    if (amountCents > available) {
      throw new PaymentsError('INSUFFICIENT', 'payout cannot exceed the available balance')
    }
    if (speed === 'instant' && !this.state(payee).instantPayoutEnabled) {
      throw new PaymentsError('INSTANT_OFF', 'instant payout stays off until the driver or fleet picks it')
    }
  }

  async payout(input: {
    payee: PayeeRef
    amountCents: number
    speed: PayoutSpeed
    confirmInstantFeeCents?: number
    idempotencyKey: string
  }): Promise<PayoutRecord> {
    const prior = this.payouts.find((row) => row.idempotencyKey === input.idempotencyKey)
    if (prior) return prior
    this.assertPayoutAllowed(input.payee, input.amountCents, input.speed)
    const quote = quotePayoutFee(input.amountCents, input.speed)
    if (input.speed === 'instant' && input.confirmInstantFeeCents !== quote.payeeFeeCents) {
      throw new PaymentsError('FEE_UNCONFIRMED', 'instant payout needs the exact processor cost confirmed')
    }
    const processor = await this.provider.payout({
      payee: input.payee,
      amountCents: quote.netCents,
      speed: input.speed,
      idempotencyKey: input.idempotencyKey,
    })
    const now = this.clock.now()
    if (input.speed === 'standard') {
      this.ledger.post({
        idempotencyKey: `${input.idempotencyKey}:ledger`,
        kind: 'payout',
        occurredAt: now,
        memo: 'Standard payout. The payee is charged nothing.',
        lines: [
          { account: this.availableAccount(input.payee), amountCents: input.amountCents },
          { account: this.paidAccount(input.payee), amountCents: -input.amountCents },
        ],
      })
      this.ledger.post({
        idempotencyKey: `${input.idempotencyKey}:cash`,
        kind: 'payout_cash',
        occurredAt: now,
        memo: 'Cash leaves the processor for a standard payout.',
        lines: [
          { account: this.paidAccount(input.payee), amountCents: input.amountCents },
          { account: 'processor_clearing', amountCents: -input.amountCents },
        ],
      })
      if (quote.operatorOverheadCents > 0) {
        this.ledger.post({
          idempotencyKey: `${input.idempotencyKey}:overhead`,
          kind: 'payout_overhead',
          occurredAt: now,
          memo: 'Standard payout processor cost stays with the operator, inside the disclosed operator fee.',
          lines: [
            { account: 'operator_payout_overhead', amountCents: quote.operatorOverheadCents },
            { account: 'processor_clearing', amountCents: -quote.operatorOverheadCents },
          ],
        })
      }
    } else {
      this.ledger.post({
        idempotencyKey: `${input.idempotencyKey}:ledger`,
        kind: 'payout_instant',
        occurredAt: now,
        memo: `Instant payout. Processor cost ${quote.payeeFeeCents} cents confirmed by the payee.`,
        lines: [
          { account: this.availableAccount(input.payee), amountCents: input.amountCents },
          { account: this.paidAccount(input.payee), amountCents: -quote.netCents },
          { account: 'processor_clearing', amountCents: -quote.payeeFeeCents },
        ],
      })
      this.ledger.post({
        idempotencyKey: `${input.idempotencyKey}:cash`,
        kind: 'payout_cash',
        occurredAt: now,
        memo: 'Cash leaves the processor for the instant payout net of the confirmed fee.',
        lines: [
          { account: this.paidAccount(input.payee), amountCents: quote.netCents },
          { account: 'processor_clearing', amountCents: -quote.netCents },
        ],
      })
    }
    const record: PayoutRecord = {
      id: this.next('pay'),
      payee: input.payee,
      amountCents: input.amountCents,
      feeCents: quote.payeeFeeCents,
      netCents: quote.netCents,
      speed: input.speed,
      status: 'paid',
      processorPayoutId: processor.id,
      idempotencyKey: input.idempotencyKey,
      createdAt: now.toISOString(),
    }
    this.payouts.push(record)
    this.markPaidOut(input.payee, input.amountCents)
    this.log('payout.sent', {
      id: record.id,
      payee: record.payee,
      amountCents: record.amountCents,
      feeCents: record.feeCents,
      speed: record.speed,
    })
    return record
  }

  async refund(input: {
    tripId: string
    amountCents: number
    idempotencyKey: string
    kind?: 'refund' | 'chargeback'
  }): Promise<RefundRecord> {
    const prior = this.refunds.find((row) => row.idempotencyKey === input.idempotencyKey)
    if (prior) return prior
    assertCents(input.amountCents, 'amountCents', false)
    const payment = this.tripPayments.find((row) => row.tripId === input.tripId)
    const charge = this.charges.find((row) => row.tripId === input.tripId)
    if (!payment || !charge) throw new PaymentsError('NO_TRIP', 'refund needs a settled trip payment')
    if (payment.riderChargeCents <= 0) {
      throw new PaymentsError('BAD_AMOUNT', 'this trip has no rider charge to refund')
    }
    if (input.amountCents > payment.riderChargeCents) {
      throw new PaymentsError('BAD_AMOUNT', 'refund cannot exceed the rider charge')
    }
    const alreadyRefunded = this.refunds
      .filter((row) => row.tripId === input.tripId)
      .reduce((sum, row) => sum + row.amountCents, 0)
    if (alreadyRefunded + input.amountCents > payment.riderChargeCents) {
      throw new PaymentsError('BAD_AMOUNT', 'refund cannot exceed the rider charge')
    }
    const processor = await this.provider.refund({
      chargeId: charge.processorChargeId,
      amountCents: input.amountCents,
      idempotencyKey: input.idempotencyKey,
    })
    if (payment.processorTransferId) {
      const reversible = Math.min(input.amountCents, payment.payeeCents)
      if (reversible > 0) {
        await this.provider.reverseTransfer({
          transferId: payment.processorTransferId,
          amountCents: reversible,
          idempotencyKey: `${input.idempotencyKey}:reversal`,
        })
      }
    }
    const now = this.clock.now()
    const hold = payment.holdId ? this.holds.find((row) => row.id === payment.holdId) : undefined
    const stillHeld = Boolean(hold && !hold.releasedAt && hold.remainingCents > 0)
    const unpaidReleased = hold && hold.releasedAt ? Math.max(0, hold.releasedCents - hold.paidOutCents) : 0
    let fromHoldCents = 0
    let fromAvailableCents = 0
    let operatorLossCents = 0
    if (stillHeld && hold) {
      fromHoldCents = Math.min(hold.remainingCents, input.amountCents)
      hold.remainingCents -= fromHoldCents
      const rest = input.amountCents - fromHoldCents
      const operatorShare = Math.min(payment.operatorFeeCents, rest)
      operatorLossCents = rest - operatorShare
      const lines = [{ account: 'processor_clearing', amountCents: -input.amountCents }]
      if (fromHoldCents > 0) lines.push({ account: this.pendingAccount(payment.payee), amountCents: fromHoldCents })
      if (operatorShare > 0) lines.push({ account: 'operator_fee', amountCents: operatorShare })
      if (operatorLossCents > 0) lines.push({ account: 'operator_loss', amountCents: operatorLossCents })
      this.ledger.post({
        idempotencyKey: `${input.idempotencyKey}:ledger`,
        kind: input.kind ?? 'refund',
        occurredAt: now,
        memo: 'Refund during the hold comes out of the held balance first.',
        lines,
      })
    } else if (hold && unpaidReleased > 0) {
      fromAvailableCents = Math.min(unpaidReleased, input.amountCents, Math.max(0, this.balance(payment.payee).availableCents))
      hold.releasedCents -= fromAvailableCents
      const rest = input.amountCents - fromAvailableCents
      const operatorShare = Math.min(payment.operatorFeeCents, rest)
      operatorLossCents = rest - operatorShare
      const lines = [{ account: 'processor_clearing', amountCents: -input.amountCents }]
      if (fromAvailableCents > 0) lines.push({ account: this.availableAccount(payment.payee), amountCents: fromAvailableCents })
      if (operatorShare > 0) lines.push({ account: 'operator_fee', amountCents: operatorShare })
      if (operatorLossCents > 0) lines.push({ account: 'operator_loss', amountCents: operatorLossCents })
      this.ledger.post({
        idempotencyKey: `${input.idempotencyKey}:ledger`,
        kind: input.kind ?? 'refund',
        occurredAt: now,
        memo: 'Refund after the hold and before payout comes out of the unpaid available balance.',
        lines,
      })
    } else {
      operatorLossCents = input.amountCents
      this.ledger.post({
        idempotencyKey: `${input.idempotencyKey}:ledger`,
        kind: input.kind ?? 'refund',
        occurredAt: now,
        memo: 'After payout the operator carries the refund or chargeback unless a dispute finds the payee at fault.',
        lines: [
          { account: 'operator_loss', amountCents: input.amountCents },
          { account: 'processor_clearing', amountCents: -input.amountCents },
        ],
      })
    }
    const record: RefundRecord = {
      id: this.next('rfd'),
      tripId: input.tripId,
      chargeId: charge.id,
      amountCents: input.amountCents,
      fromHoldCents,
      fromAvailableCents,
      operatorLossCents,
      recoveredCents: 0,
      processorRefundId: processor.id,
      idempotencyKey: input.idempotencyKey,
      createdAt: now.toISOString(),
    }
    this.refunds.push(record)
    this.log(input.kind === 'chargeback' ? 'chargeback.recorded' : 'refund.recorded', {
      id: record.id,
      tripId: record.tripId,
      amountCents: record.amountCents,
      fromHoldCents,
      fromAvailableCents,
      operatorLossCents,
      duringHold: stillHeld,
    })
    return record
  }

  openDispute(input: { tripId: string; amountCents: number; kind: 'refund' | 'chargeback' }): DisputeRecord {
    const payment = this.tripPayments.find((row) => row.tripId === input.tripId)
    if (!payment) throw new PaymentsError('NO_TRIP', 'a dispute needs a settled trip')
    assertCents(input.amountCents, 'amountCents', false)
    const hold = payment.holdId ? this.holds.find((row) => row.id === payment.holdId) : undefined
    if (hold && !hold.releasedAt) hold.frozen = true
    const record: DisputeRecord = {
      id: this.next('dsp'),
      tripId: input.tripId,
      payee: payment.payee,
      amountCents: input.amountCents,
      kind: input.kind,
      status: 'open',
      finding: null,
      appealNote: null,
      createdAt: this.clock.now().toISOString(),
      decidedAt: null,
    }
    this.disputes.push(record)
    this.log('dispute.opened', { id: record.id, tripId: record.tripId, kind: record.kind })
    return record
  }

  decideDispute(input: {
    disputeId: string
    finding: 'payee_at_fault' | 'operator_bears'
    reason?: string
  }): DisputeRecord {
    const dispute = this.disputes.find((row) => row.id === input.disputeId)
    if (!dispute) throw new PaymentsError('NO_DISPUTE', 'dispute not found')
    if (dispute.status !== 'open' && dispute.status !== 'appealed') {
      throw new PaymentsError('DISPUTE_CLOSED', 'only an open or appealed dispute can be decided')
    }
    if (input.finding === 'payee_at_fault' && !input.reason?.trim()) {
      throw new PaymentsError('BAD_NOTE', 'an at-fault decision needs a written reason')
    }
    const previous = dispute.finding
    dispute.finding = input.finding
    dispute.status = dispute.status === 'appealed' ? 'appeal_decided' : 'decided'
    dispute.decidedAt = this.clock.now().toISOString()
    const hold = this.holds.find((row) => row.tripId === dispute.tripId)
    if (hold) hold.frozen = false
    const operatorLoss = this.refunds
      .filter((row) => row.tripId === dispute.tripId)
      .reduce((sum, row) => sum + row.operatorLossCents, 0)
    if (input.finding === 'payee_at_fault' && previous !== 'payee_at_fault' && operatorLoss > 0) {
      this.state(dispute.payee).recoveryDueCents += operatorLoss
      this.applyAvailableRecovery(dispute.payee)
    }
    if (input.finding === 'operator_bears' && previous === 'payee_at_fault') {
      this.state(dispute.payee).recoveryDueCents = Math.max(
        0,
        this.state(dispute.payee).recoveryDueCents - operatorLoss,
      )
    }
    this.log('dispute.decided', { disputeId: dispute.id, finding: input.finding, appealable: true })
    return dispute
  }

  appealDispute(input: { disputeId: string; note: string }): DisputeRecord {
    const dispute = this.disputes.find((row) => row.id === input.disputeId)
    if (!dispute) throw new PaymentsError('NO_DISPUTE', 'dispute not found')
    if (dispute.status !== 'decided') {
      throw new PaymentsError('NO_APPEAL', 'only a decided dispute can be appealed')
    }
    if (!input.note.trim()) throw new PaymentsError('BAD_NOTE', 'an appeal needs a note')
    dispute.status = 'appealed'
    dispute.appealNote = input.note.trim()
    this.log('dispute.appealed', { disputeId: dispute.id, note: dispute.appealNote })
    return dispute
  }

  adjust(input: {
    payee: PayeeRef | null
    tripId: string | null
    amountCents: number
    reason: string
    idempotencyKey: string
  }): AdjustmentRecord {
    const prior = this.adjustments.find((row) => row.idempotencyKey === input.idempotencyKey)
    if (prior) return prior
    if (!Number.isSafeInteger(input.amountCents) || input.amountCents === 0) {
      throw new PaymentsError('BAD_AMOUNT', 'an adjustment is a non-zero integer number of cents')
    }
    if (!input.reason.trim()) throw new PaymentsError('BAD_NOTE', 'an adjustment needs a reason')
    if (input.payee && input.amountCents < 0) {
      const nextAvailable = this.balance(input.payee).availableCents + input.amountCents
      if (nextAvailable < 0 && !this.state(input.payee).negativeBalanceConsent) {
        throw new PaymentsError('NEGATIVE_BALANCE', 'an adjustment cannot push a payee into an unconsented negative balance')
      }
    }
    const now = this.clock.now()
    const payeeAccount = input.payee ? this.availableAccount(input.payee) : 'operator_loss'
    this.ledger.post({
      idempotencyKey: `${input.idempotencyKey}:ledger`,
      kind: 'adjustment',
      occurredAt: now,
      memo: input.reason,
      lines: [
        { account: payeeAccount, amountCents: -input.amountCents },
        { account: 'operator_loss', amountCents: input.amountCents },
      ],
    })
    const record: AdjustmentRecord = {
      id: this.next('adj'),
      payee: input.payee,
      tripId: input.tripId,
      amountCents: input.amountCents,
      reason: input.reason.trim(),
      idempotencyKey: input.idempotencyKey,
      createdAt: now.toISOString(),
    }
    this.adjustments.push(record)
    this.log('adjustment.recorded', { id: record.id, amountCents: record.amountCents, reason: record.reason })
    return record
  }

  private markPaidOut(payee: PayeeRef, amountCents: number): void {
    let left = amountCents
    for (const hold of this.holds) {
      if (left <= 0) break
      if (hold.payee.kind !== payee.kind || hold.payee.id !== payee.id || !hold.releasedAt) continue
      const unpaid = Math.max(0, hold.releasedCents - hold.paidOutCents)
      const take = Math.min(unpaid, left)
      hold.paidOutCents += take
      left -= take
    }
  }

  private takeRecovery(payee: PayeeRef, payeeCents: number): number {
    const state = this.state(payee)
    if (state.recoveryDueCents <= 0 || payeeCents <= 0) return 0
    const take = Math.min(state.recoveryDueCents, payeeCents)
    state.recoveryDueCents -= take
    this.log('recovery.from_earnings', { payee, takeCents: take, remainingDueCents: state.recoveryDueCents })
    return take
  }

  private applyAvailableRecovery(payee: PayeeRef): void {
    const state = this.state(payee)
    const available = this.balance(payee).availableCents
    if (state.recoveryDueCents <= 0 || available <= 0) return
    const take = Math.min(state.recoveryDueCents, available)
    const now = this.clock.now()
    this.ledger.post({
      idempotencyKey: `recover:${this.payeeKey(payee)}:${now.toISOString()}:${take}`,
      kind: 'recovery',
      occurredAt: now,
      memo: 'Recovery from available earnings after a dispute finding. The balance is not pushed negative.',
      lines: [
        { account: this.availableAccount(payee), amountCents: take },
        { account: 'operator_loss', amountCents: -take },
      ],
    })
    state.recoveryDueCents -= take
    const refund = [...this.refunds].reverse().find((row) => row.tripId && this.tripPayments.find((p) => p.tripId === row.tripId)?.payee.id === payee.id)
    if (refund) refund.recoveredCents += take
    this.log('recovery.from_available', { payee, takeCents: take })
  }
}

export function createPaymentsEngine(options: PaymentsEngineOptions): PaymentsEngine {
  return new PaymentsEngine(options)
}
