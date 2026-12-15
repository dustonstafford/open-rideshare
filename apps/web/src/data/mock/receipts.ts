import { buildReceipt, type Receipt } from '../../domain/receipt'

function line(label: string, amountCents: number, costType?: string) {
  return costType ? { label, amountCents, costType } : { label, amountCents }
}

/** Sample history. Each receipt is checked so the lines match the charge. */
export const historyReceipts: Receipt[] = [
  buildReceipt({
    id: 'sd-1001',
    completedAt: '2026-12-02T22:40:00.000Z',
    pickupLabel: 'San Diego International Airport',
    dropoffLabel: 'Balboa Park',
    car: 'Honda Civic',
    quotedTotalCents: 2940,
    holdReleaseCents: 380,
    tipCents: 250,
    driverLines: [
      line('Per-minute', 840),
      line('Per-mile', 756),
      line('Pickup drive', 318),
      line('Return charge earned', 126),
      line('High-demand adjustment', 200),
    ],
    operatorLines: [
      line('Ride-period insurance', 186, 'Ride-period insurance'),
      line('Card processing', 94, 'Card processing'),
      line('Servers and hosting', 40, 'Servers and hosting'),
    ],
  }),
  buildReceipt({
    id: 'sd-1002',
    completedAt: '2026-12-05T19:05:00.000Z',
    pickupLabel: 'North Park',
    dropoffLabel: 'Ocean Beach Pier',
    car: 'Toyota Corolla',
    quotedTotalCents: 1517,
    holdReleaseCents: 0,
    tipCents: 0,
    driverLines: [line('Per-minute', 612), line('Per-mile', 490), line('Pickup drive', 204)],
    operatorLines: [
      line('Ride-period insurance', 112, 'Ride-period insurance'),
      line('Card processing', 71, 'Card processing'),
      line('Servers and hosting', 28, 'Servers and hosting'),
    ],
  }),
  buildReceipt({
    id: 'sd-1003',
    completedAt: '2026-12-07T17:20:00.000Z',
    pickupLabel: 'Little Italy',
    dropoffLabel: 'Petco Park',
    car: 'Hyundai Elantra',
    quotedTotalCents: 1145,
    holdReleaseCents: 0,
    tipCents: 0,
    driverLines: [line('Per-minute', 455), line('Per-mile', 380), line('Pickup drive', 150)],
    operatorLines: [
      line('Ride-period insurance', 88, 'Ride-period insurance'),
      line('Card processing', 52, 'Card processing'),
      line('Servers and hosting', 20, 'Servers and hosting'),
    ],
  }),
  buildReceipt({
    id: 'sd-wait',
    completedAt: '2026-12-08T16:40:00.000Z',
    pickupLabel: 'North Park',
    dropoffLabel: 'Balboa Park',
    car: 'Honda Civic',
    quotedTotalCents: 2000,
    holdReleaseCents: 0,
    tipCents: 0,
    driverLines: [
      line('Pickup wait', 200),
      line('Per-minute', 800),
      line('Per-mile', 600),
      line('Pickup drive', 200),
    ],
    operatorLines: [
      line('Ride-period insurance', 150, 'Ride-period insurance'),
      line('Card processing', 50, 'Card processing'),
    ],
  }),
]
