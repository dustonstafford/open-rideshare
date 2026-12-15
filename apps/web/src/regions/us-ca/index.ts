import { eligibilitySummary, type EligibilityRules } from '../../domain/eligibility'
import type { RegionModule } from '../types'

/**
 * California eligibility from General Order 157-E and the CPUC basics PDF.
 * These numbers are the region's rules. An operator cannot edit them.
 * There is no vehicle-age field. No region can set one, and General Order 157-E does not either.
 *
 * driverWage, insurance, and backgroundCheck are on for this region.
 * This folder does not ship wage floors or insurance amounts. The operator enters those.
 * The rider fare list does not change because of those flags.
 */
export const usCaEligibility: EligibilityRules = {
  minimumDriverAge: 21,
  minimumDrivingHistoryYears: 1,
  inspection: {
    points: 19,
    beforeFirstUse: true,
    everyMonths: 12,
    everyMiles: 50_000,
  },
  maxSeatsIncludingDriver: 8,
  personalVehicleOnly: true,
}

export const usCaRegion = {
  id: 'us-ca',
  name: 'California',
  sources: [
    {
      title: 'CPUC General Order 157-E (age, driving history, 19-point inspection, seats)',
      url: 'https://docs.cpuc.ca.gov/PublishedDocs/Published/G000/M322/K150/322150628.pdf',
    },
    {
      title: 'CPUC basic information for transportation network companies',
      url: 'https://www.cpuc.ca.gov/-/media/cpuc-website/files/uploadedfiles/cpuc_public_website/content/licensing/transportation_network_companies/basicinformationfortncs.pdf',
    },
    {
      title: 'Business and Professions Code section 7453 (driver earnings)',
      url: 'https://leginfo.legislature.ca.gov/faces/codes_displaySection.xhtml?lawCode=BPC&sectionNum=7453',
    },
    {
      title: 'Public Utilities Code section 5433 (insurance)',
      url: 'https://leginfo.legislature.ca.gov/faces/codes_displaySection.xhtml?lawCode=PUC&sectionNum=5433',
    },
    {
      title: 'CPUC Decision 17-11-010 (background checks)',
      url: 'https://docs.cpuc.ca.gov/PublishedDocs/Published/G000/M199/K073/199073743.pdf',
    },
    {
      title: 'Public Utilities Code section 5444 (DMV driving record)',
      url: 'https://leginfo.legislature.ca.gov/faces/codes_displaySection.xhtml?lawCode=PUC&sectionNum=5444',
    },
    {
      title: 'General Order 157-E sections 11.06 and 11.17 (driving record and Employer Pull Notice)',
      url: 'https://docs.cpuc.ca.gov/PublishedDocs/Published/G000/M322/K150/322150628.pdf',
    },
    {
      title: 'Public Utilities Code section 5445.1 and General Order 157-E section 11.11 (match screen)',
      url: 'https://leginfo.legislature.ca.gov/faces/codes_displaySection.xhtml?lawCode=PUC&sectionNum=5445.1',
    },
  ],
  modules: ['driverWage', 'insurance', 'backgroundCheck'],
  eligibility: usCaEligibility,
  driverCopy: eligibilitySummary(usCaEligibility),
  driverNote: 'These are California legal minimums. An operator cannot change them.',
  riderCheckLabel: null,
} satisfies RegionModule

/**
 * Driving-record schedule for this preset.
 * Research from a legal first pass, not legal advice.
 * General Order 157-E section 11.06 says before the driver starts, then quarterly.
 * Section 11.17 and Public Utilities Code section 5444 require DMV Employer Pull Notice enrollment.
 * The CPUC basics PDF says annually. This preset follows the order. An operator cannot change it.
 */
export const usCaDrivingRecord = {
  beforeStart: true,
  intervalMonths: 3,
  employerPullNotice: true,
} as const

/** The registration card is optional to collect. The vehicle still has to be street-legal. */
export const usCaRegistrationCardRequired = false

/** Training is a completion flag and a date. There is no certificate. */
export interface TrainingCompletion {
  completed: boolean
  /** Calendar date YYYY-MM-DD. Null until the driver finishes. */
  completedOn: string | null
}

export function trainingCompletion(completed: boolean, completedOn: string | null): TrainingCompletion {
  if (completed !== (completedOn !== null)) {
    throw new Error('A completed training record has a date, and an incomplete record does not.')
  }
  if (completedOn !== null && !/^\d{4}-\d{2}-\d{2}$/.test(completedOn)) {
    throw new Error('Training completion date is YYYY-MM-DD.')
  }
  return { completed, completedOn }
}

/** Due date for the next quarterly driving-record pull. The day of the month is kept when it exists. */
export function usCaDrivingRecordDue(checkedOn: Date): Date {
  const due = new Date(checkedOn.getTime())
  due.setUTCMonth(due.getUTCMonth() + usCaDrivingRecord.intervalMonths)
  return due
}
