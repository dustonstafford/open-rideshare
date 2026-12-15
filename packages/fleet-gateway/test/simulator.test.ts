import { describe, expect, it } from 'vitest'
import { runFleetSimulation } from '../src/simulator.js'

describe('fleet simulator', () => {
  it('runs five robotaxis through register, offers, and completed trips', async () => {
    const report = await runFleetSimulation()
    expect(report.fleetName).toBe('Northline')
    expect(report.vehicleCount).toBe(5)
    expect(report.accepted).toBe(4)
    expect(report.declined).toBe(1)
    expect(report.expired).toBe(1)
    expect(report.completed).toBe(4)
    expect(report.remoteAssists).toBe(1)
    expect(report.cleaningClaims).toBe(1)
    expect(report.supportReplies).toBe(1)
    expect(report.supplyCount).toBe(5)
  })
})
