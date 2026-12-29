export interface PilotSettings {
  pilotMode: boolean
  ledgerOnlySettlement: boolean
  approximatePilotRouting: boolean
}

export const defaultPilotSettings: PilotSettings = {
  pilotMode: false,
  ledgerOnlySettlement: false,
  approximatePilotRouting: false,
}

type RpcClient = {
  rpc: (
    name: string,
    args?: Record<string, unknown>,
  ) => Promise<{ data: Record<string, unknown> | null; error: { message: string } | null }>
}

function fromRow(row: Record<string, unknown> | null): PilotSettings {
  return {
    pilotMode: row?.pilot_mode === true,
    ledgerOnlySettlement: row?.ledger_only_settlement === true,
    approximatePilotRouting: row?.approximate_pilot_routing === true,
  }
}

export async function readPilotSettings(client: RpcClient): Promise<PilotSettings> {
  const result = await client.rpc('ride_settings')
  if (result.error) throw new Error(result.error.message)
  return fromRow(result.data)
}

/** Each call changes one switch. A null argument leaves the other switches as they are. */
export async function writePilotSwitch(
  client: RpcClient,
  change: { pilotMode?: boolean; ledgerOnlySettlement?: boolean; approximatePilotRouting?: boolean },
): Promise<PilotSettings> {
  if (change.pilotMode !== undefined || change.ledgerOnlySettlement !== undefined) {
    const result = await client.rpc('set_operator_ride_settings', {
      p_pilot_mode: change.pilotMode ?? null,
      p_ledger_only_settlement: change.ledgerOnlySettlement ?? null,
    })
    if (result.error) throw new Error(result.error.message)
  }
  if (change.approximatePilotRouting !== undefined) {
    const result = await client.rpc('set_operator_ride_guards', {
      p_complete_min_seconds: null,
      p_complete_dropoff_meters: null,
      p_approximate_pilot_routing: change.approximatePilotRouting,
    })
    if (result.error) throw new Error(result.error.message)
  }
  return readPilotSettings(client)
}
