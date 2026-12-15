import { describe, expect, it } from 'vitest'
import { tripsForProposition22 } from './engagedTime'

describe('Proposition 22 engaged time', () => {
  it('drops autonomous trips and keeps human trips in order', () => {
    const human = { id: 'h', vehicleKind: 'human' as const, engagedSeconds: 600 }
    const autonomous = { id: 'a', vehicleKind: 'autonomous' as const, engagedSeconds: 9000 }
    const kept = tripsForProposition22([autonomous, human, autonomous])
    expect(kept).toEqual([human])
    expect(human.engagedSeconds).toBe(600)
  })
})