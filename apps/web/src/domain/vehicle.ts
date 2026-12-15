/** A driver's vehicle. The ramp-or-lift flag is separate from a folding wheelchair. */

export interface VehicleAccess {
  /** The driver says this vehicle has a ramp or lift. Off until they turn it on. */
  wheelchairAccessible: boolean
  /** An operator confirmed the ramp or lift at inspection or onboarding. */
  wavVerified: boolean
  /**
   * The driver can carry and help stow the rider's own folding wheelchair.
   * On until the driver turns it off. Not required of every car.
   */
  carriesFoldingWheelchair: boolean
}

/** No rule in this product requires every car to carry a folding wheelchair. The flag stays. */
export const FOLDING_WHEELCHAIR_REQUIRED = false

export type WavClaim = 'off' | 'pending' | 'verified'

export function defaultVehicleAccess(): VehicleAccess {
  return {
    wheelchairAccessible: false,
    wavVerified: false,
    carriesFoldingWheelchair: true,
  }
}

export function wavClaim(vehicle: VehicleAccess): WavClaim {
  if (!vehicle.wheelchairAccessible) return 'off'
  return vehicle.wavVerified ? 'verified' : 'pending'
}

/** Turning the ramp or lift on starts verification. It does not mark the vehicle verified. */
export function setWheelchairAccessible(vehicle: VehicleAccess, claimed: boolean): VehicleAccess {
  if (!claimed) return { ...vehicle, wheelchairAccessible: false, wavVerified: false }
  if (vehicle.wheelchairAccessible) return vehicle
  return { ...vehicle, wheelchairAccessible: true, wavVerified: false }
}

/** A wheelchair-accessible request matches only a verified ramp or lift. The fare is unchanged. */
export function vehicleMatchesWav(vehicle: VehicleAccess, wheelchairAccessibleOnly: boolean): boolean {
  if (!wheelchairAccessibleOnly) return true
  return vehicle.wheelchairAccessible && vehicle.wavVerified
}
