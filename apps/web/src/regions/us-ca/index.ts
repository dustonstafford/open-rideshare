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
  ],
  modules: ['driverWage', 'insurance', 'backgroundCheck'],
  eligibility: usCaEligibility,
  driverCopy: eligibilitySummary(usCaEligibility),
  driverNote: 'These are California legal minimums. An operator cannot change them.',
  riderCheckLabel: null,
} satisfies RegionModule
