export type RiderCommand = 'unlock' | 'honk' | 'help' | 'emergency'

export function riderCommandNote(command: RiderCommand): string {
  if (command === 'unlock') return 'Unlock sent to the fleet.'
  if (command === 'honk') return 'Honk sent to the fleet.'
  if (command === 'help') return 'Remote assistance requested.'
  return '911 is opening, and the fleet remote team is alerted.'
}

export function ratingTarget(input: {
  vehicleKind?: 'human' | 'autonomous' | null
  fleetName?: string | null
  car: string
}): { title: string; lede: string; note: string } {
  if (input.vehicleKind === 'autonomous') {
    const name = input.fleetName?.trim() || 'this fleet'
    return {
      title: 'Rate this fleet',
      lede: name,
      note: 'This rating is for the fleet, not a person.',
    }
  }
  return {
    title: 'Rate your driver',
    lede: input.car,
    note: 'You and your driver can each leave a rating.',
  }
}
