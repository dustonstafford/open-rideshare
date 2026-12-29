export interface DriverRecord {
  id: string
  firstName: string
  make: string
  model: string
  seats: number
  /** One-decimal star average. Hidden while reviewCount is under the operator threshold. */
  rating: number
  reviewCount: number
  plate: string
  perMileCents: number
  perMinuteCents: number
  /** Free minutes at pickup. Default 2 when omitted. 0 to 5. */
  pickupGraceMinutes?: number
  /** Included in the total. The booking list does not break it out. */
  highDemandCents: number
  lng: number
  lat: number
  zoneLng: number
  zoneLat: number
  /** Offline until the rider's standby window ends. */
  standby: boolean
  /** Added only when the rider confirms, so a changed fare can be accepted. */
  priceBumpCents: number
  /**
   * Operator record. The none region shows this on the fare list.
   * It does not block the driver.
   */
  backgroundCheckOnFile: boolean
  /** Operator record of a vehicle inspection. Shown with the background check. Not a gate. */
  vehicleInspectionOnFile: boolean
  /** Ramp or lift. Off until the driver claims it. */
  wheelchairAccessible?: boolean
  /** Operator confirmation. A claim alone does not set this. */
  wavVerified?: boolean
  /** Folding wheelchair. On unless the driver turns it off. */
  carriesFoldingWheelchair?: boolean
  /** Absent means a person is driving. */
  vehicleKind?: 'human' | 'autonomous'
  fleetId?: string
  fleetName?: string
}

export const drivers: DriverRecord[] = [
  {
    id: 'civic',
    firstName: 'Jordan',
    make: 'Honda',
    model: 'Civic',
    seats: 5,
    rating: 4.9,
    reviewCount: 42,
    plate: '8NXR241',
    perMileCents: 92,
    perMinuteCents: 30,
    highDemandCents: 0,
    lng: -117.171,
    lat: 32.729,
    zoneLng: -117.13,
    zoneLat: 32.75,
    standby: false,
    priceBumpCents: 0,
    backgroundCheckOnFile: true,
    vehicleInspectionOnFile: true,
  },
  {
    id: 'northline',
    firstName: 'Northline',
    make: 'Northline',
    model: 'S4',
    seats: 4,
    rating: 4.8,
    reviewCount: 26,
    plate: 'AV-2041',
    perMileCents: 96,
    perMinuteCents: 32,
    highDemandCents: 0,
    lng: -117.175,
    lat: 32.722,
    zoneLng: -117.13,
    zoneLat: 32.75,
    standby: false,
    priceBumpCents: 0,
    backgroundCheckOnFile: true,
    vehicleInspectionOnFile: true,
    vehicleKind: 'autonomous',
    fleetId: 'fleet-northline',
    fleetName: 'Northline',
  },
  {
    id: 'corolla',
    firstName: 'Sam',
    make: 'Toyota',
    model: 'Corolla',
    seats: 5,
    rating: 4.6,
    reviewCount: 18,
    plate: '6KLM902',
    perMileCents: 110,
    perMinuteCents: 36,
    highDemandCents: 0,
    lng: -117.158,
    lat: 32.74,
    zoneLng: -117.14,
    zoneLat: 32.76,
    standby: false,
    priceBumpCents: 0,
    backgroundCheckOnFile: true,
    vehicleInspectionOnFile: false,
  },
  {
    id: 'prius',
    firstName: 'Riley',
    make: 'Toyota',
    model: 'Prius',
    seats: 5,
    rating: 4.8,
    reviewCount: 30,
    plate: '4PRI018',
    perMileCents: 66,
    perMinuteCents: 21,
    highDemandCents: 0,
    lng: -117.182,
    lat: 32.716,
    zoneLng: -117.15,
    zoneLat: 32.74,
    standby: true,
    priceBumpCents: 0,
    backgroundCheckOnFile: true,
    vehicleInspectionOnFile: true,
  },
  {
    id: 'elantra',
    firstName: 'Avery',
    make: 'Hyundai',
    model: 'Elantra',
    seats: 5,
    rating: 4.4,
    reviewCount: 12,
    plate: '9HNE334',
    perMileCents: 118,
    perMinuteCents: 34,
    highDemandCents: 175,
    lng: -117.19,
    lat: 32.746,
    zoneLng: -117.12,
    zoneLat: 32.75,
    standby: false,
    priceBumpCents: 0,
    backgroundCheckOnFile: false,
    vehicleInspectionOnFile: true,
  },
  {
    id: 'crosstrek',
    firstName: 'Quinn',
    make: 'Subaru',
    model: 'Crosstrek',
    seats: 5,
    rating: 4.2,
    reviewCount: 3,
    plate: '2SUB771',
    perMileCents: 150,
    perMinuteCents: 44,
    highDemandCents: 0,
    lng: -117.161,
    lat: 32.708,
    zoneLng: -117.16,
    zoneLat: 32.76,
    standby: true,
    priceBumpCents: 0,
    backgroundCheckOnFile: false,
    vehicleInspectionOnFile: false,
  },
  {
    id: 'camry',
    firstName: 'Morgan',
    make: 'Toyota',
    model: 'Camry',
    seats: 5,
    rating: 4.7,
    reviewCount: 22,
    plate: '5CMY618',
    perMileCents: 104,
    perMinuteCents: 33,
    highDemandCents: 0,
    lng: -117.176,
    lat: 32.719,
    zoneLng: -117.135,
    zoneLat: 32.755,
    standby: false,
    priceBumpCents: 80,
    backgroundCheckOnFile: true,
    vehicleInspectionOnFile: true,
  },
  {
    id: 'maverick',
    firstName: 'Casey',
    make: 'Ford',
    model: 'Maverick',
    seats: 4,
    rating: 4.1,
    reviewCount: 9,
    plate: '3FRD440',
    perMileCents: 40,
    perMinuteCents: 16,
    highDemandCents: 0,
    lng: -116.97,
    lat: 32.72,
    zoneLng: -117.0,
    zoneLat: 32.75,
    standby: false,
    priceBumpCents: 0,
    backgroundCheckOnFile: false,
    vehicleInspectionOnFile: false,
  },
  {
    id: 'mx5',
    firstName: 'Remy',
    make: 'Mazda',
    model: 'MX-5',
    seats: 2,
    rating: 4.9,
    reviewCount: 15,
    plate: '1MX5019',
    perMileCents: 130,
    perMinuteCents: 40,
    highDemandCents: 0,
    lng: -117.166,
    lat: 32.715,
    zoneLng: -117.14,
    zoneLat: 32.74,
    standby: false,
    priceBumpCents: 0,
    backgroundCheckOnFile: true,
    vehicleInspectionOnFile: false,
  },
  {
    id: 'fit',
    firstName: 'Elena',
    make: 'Honda',
    model: 'Fit',
    seats: 5,
    rating: 4.7,
    reviewCount: 19,
    plate: '7FIT204',
    perMileCents: 98,
    perMinuteCents: 31,
    highDemandCents: 0,
    lng: -117.038,
    lat: 32.781,
    zoneLng: -117.04,
    zoneLat: 32.79,
    standby: false,
    priceBumpCents: 0,
    backgroundCheckOnFile: true,
    vehicleInspectionOnFile: true,
  },
  {
    id: 'leaf',
    firstName: 'Noah',
    make: 'Nissan',
    model: 'Leaf',
    seats: 5,
    rating: 4.5,
    reviewCount: 11,
    plate: '2LEAF88',
    perMileCents: 88,
    perMinuteCents: 28,
    highDemandCents: 0,
    lng: -117.062,
    lat: 32.772,
    zoneLng: -117.06,
    zoneLat: 32.78,
    standby: false,
    priceBumpCents: 0,
    backgroundCheckOnFile: true,
    vehicleInspectionOnFile: true,
  },
]
