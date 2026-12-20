# Insurance

This note is about California transportation network company coverage. It is an example of the amounts. It is not a default, and the software does not turn it on from a GPS location. The `us-ca` region turns the insurance requirements module on. `none` leaves it off. The region does not fill these amounts. They are the statute. They are not a coverage opinion. This is not legal advice.

The statute is [Public Utilities Code section 5433](https://leginfo.legislature.ca.gov/faces/codes_displaySection.xhtml?lawCode=PUC&sectionNum=5433), as amended by [SB 371](https://leginfo.legislature.ca.gov/faces/billTextClient.xhtml?bill_id=202520260SB371), effective January 1, 2026. Occupational accident coverage is [Business and Professions Code section 7455](https://leginfo.legislature.ca.gov/faces/codes_displaySection.xhtml?lawCode=BPC&sectionNum=7455). The written disclosure is [Public Utilities Code section 5432](https://leginfo.legislature.ca.gov/faces/codes_displaySection.xhtml?lawCode=PUC&sectionNum=5432).

## Periods

The trade names below match the periods on the [CPUC insurance page](https://www.cpuc.ca.gov/tncinsurance). Section 5433 uses time windows, not those names.

**Period 0, app off.** Section 5433 starts when the driver logs on. While the driver is logged off, that section does not apply. The coverage for that time is the driver's personal automobile policy, if that policy applies. This is not a coverage opinion.

**Period 1, app on and waiting.** This is section 5433(c). It runs from log-on until the driver accepts a request, and again from the end of the ride until the next accept or until log-off. Primary coverage is at least $50,000 for death and personal injury per person, $100,000 for death and personal injury per incident, and $30,000 for property damage. A driver policy, a company policy, or a combination can meet that primary limit. The company policy in section 5433(c)(1)(B) has to respond if the driver's policy has ceased, has been canceled, or is not maintained. If a driver policy that was counted for this section lapses or ceases, section 5433(e) requires the company to provide the coverage from the first dollar of the claim. Section 5433(d) says company coverage does not wait on a personal policy denying the claim.

The same period includes excess coverage of at least $200,000 per occurrence, above the primary limit. Section 5433(c)(2) says the company shall maintain that excess. Section 5433(c)(4) says the company may meet subdivision (c) through a driver policy only when the company verifies that the policy is maintained and is specifically written to cover use of the vehicle on the company's platform.

**Periods 2 and 3, accept through drop-off.** This is section 5433(b). It runs from accept until the ride is complete, or until the transaction on the app is complete, whichever is later. Primary coverage is $1,000,000 for death, personal injury, and property damage. A driver policy, a company policy, or a combination can meet it. A driver policy counts only when the company verifies that it is maintained and is specifically written to cover use of the vehicle on the company's platform. That is section 5433(b)(1) and (b)(4). A personal auto policy does not meet that sentence. Published rideshare endorsements that were checked describe a Period 1 gap. They do not state a $1,000,000 limit written for platform use. See the sources under Cost estimates.

**Period 3 only, passenger in the car.** Section 5433(b)(2) requires uninsured and underinsured motorist coverage of $60,000 per person and $300,000 per incident, from the moment a passenger enters the vehicle until the passenger exits. That coverage is primary over any other uninsured or underinsured motorist coverage. The statute says it is solely the transportation network company's obligation.

## What the CPUC page still says

The [CPUC insurance page](https://www.cpuc.ca.gov/tncinsurance), read on 2026-12-08, says a verified driver policy can satisfy the $200,000 waiting-period excess. It also says a verified driver policy can satisfy the Period 3 uninsured and underinsured motorist coverage. Section 5433(b)(2) says that uninsured and underinsured motorist coverage is solely the company's obligation. Section 5433(c)(2) says the company shall maintain the excess, and section 5433(c)(4) is the verified-driver path for subdivision (c). The statute is the text to follow. The page is a summary. This is not legal advice.

## Occupational accident

[Section 7455](https://leginfo.legislature.ca.gov/faces/codes_displaySection.xhtml?lawCode=BPC&sectionNum=7455) says a network company shall not operate in California for more than 90 days unless it carries, provides, or otherwise makes available occupational accident insurance for injuries while the driver is online. The minimums in that section are medical expenses of at least $1,000,000, and disability payments equal to 66 percent of the driver's average weekly earnings, with the weekly minimum and maximum taken from Labor Code section 4453, for up to 104 weeks. Average weekly earnings are the driver's earnings from all network companies in the 28 days before the accident, divided by four. Accidental death coverage for dependents uses Labor Code sections 4701 and 4702 for burial expenses and death benefits. This note does not restate those Labor Code dollar amounts. The recommended default, pending a lawyer, is that the operator pays this premium and does not charge the driver. [Open question 60](../OPEN_QUESTIONS.md) stays open.

## Collision, comprehensive, and medical payments

Section 5433 does not require collision, comprehensive, or medical payments coverage on the driver's own car. [Section 5432](https://leginfo.legislature.ca.gov/faces/codes_displaySection.xhtml?lawCode=PUC&sectionNum=5432) does require a written disclosure to drivers. The disclosure states the coverage and limits the company provides. It states that the driver's personal automobile policy will not provide coverage because the driver uses the vehicle on the platform. It states that the personal policy will not provide collision or comprehensive coverage from log-on to log-off. Section 5432 does not mention medical payments. An operator who does not provide medical payments can say so in the same notice.

That disclosure is an operator setting. It is off by default. The California example preset includes the section 5432 text when the operator applies the preset. The operator can turn it off before saving. Applying the preset is still a choice. The software does not turn the setting on from a location. See [Operator settings](../OPERATOR_SETTINGS.md).

## Recommended arrangement

The module still lets each operator set the split. The recommendation below is for an operator who applies the California example. It does not replace that setting.

Drivers carry a verified Period 1 endorsement on a personal policy. The operator carries one usage-based fleet policy for the $1,000,000 primary coverage in Periods 2 and 3, the Period 3 uninsured and underinsured motorist coverage, the $200,000 waiting-period excess, the occupational accident coverage, and the first-dollar backstop if a driver's Period 1 policy lapses.

The reason is pooling. A usage-based fleet policy prices the miles the company actually insures. A separate $1,000,000 commercial policy on every car prices each driver as a full-time commercial risk, including a driver who works a few hours. The driver's own Period 1 premium stays inside that driver's per-mile and per-minute rates. It is not a separate fare line. The operator's fleet premium, other than the occupational accident premium, is a cost-matched fee on the fares of the drivers that policy covers. See [Regional rules](REGIONAL_RULES.md) and [Cost engine](COST_ENGINE.md).

The occupational accident premium is the exception. The recommended default, pending a lawyer, is that the operator pays it and does not charge the driver. Section 7455 puts the duty on the network company. Section 7453 compares the earnings the driver receives with the floor, and a charge to the driver would lower those earnings. [Open question 60](../OPEN_QUESTIONS.md) stays open. This is not legal advice.

## Cost estimates

Every dollar figure in this section is an estimate or a published minimum. None of them is a quote. No public rate for a small transportation network company was found. The carriers writing this coverage are surplus-lines carriers, as [American Business Insurance](https://abiweb.com/how-to-insure-transportation-network-companies-a-detailed-guide-to-getting-your-tnc-off-the-ground/) describes. Real quotes are [open question 63](../OPEN_QUESTIONS.md).

A Period 1 rideshare endorsement in California is described at about $10 to $25 a month on an existing personal policy. That range is on [Stonecrest](https://stonecrestinsurance.com/blog/rideshare-insurance-california/) (updated November 16, 2026) and on [J. Flores](https://www.lokavine.com/j-flores-insurance-agency-inc/rideshare-insurance-san-diego-uber-lyft-drivers). Stonecrest also says those endorsements do not duplicate the company's Period 2 and Period 3 commercial coverage. Those pages are agency estimates, not a rate filing.

A per-driver commercial policy at the $1,000,000 platform limit is a different product. This note uses a rough estimate of about $1,000 or more a month per car for that policy. A public rate card for it was not found. Agency pages that quote a few hundred dollars a month for commercial auto do not state this $1,000,000 platform limit, so those lower figures are not used here.

Fleet policies publish minimum premiums, not a small-operator rate:

- [American Business Insurance](https://abiweb.com/how-to-insure-transportation-network-companies-a-detailed-guide-to-getting-your-tnc-off-the-ground/) (October 11, 2022) says most insurers in this space have minimum premiums of $75,000 to $100,000.
- [MOTER](https://www.mynewmarkets.com/listings/x6rvrp), also on its [highlights sheet](https://www.swan-ins.com/emails/2024_05/MOTER-Highlights.pdf), lists a $75,000 minimum premium. The listing also requires at least one year in business and 10 units, and it is not available in New York or Massachusetts.
- [National E&S](https://nationaleands.com/telematics-auto-program/) lists a $100,000 minimum premium for transportation network companies and on-demand delivery on its telematics program, and $80,000 for a standalone transportation network company risk. That program is not available in New York. The same page says the rate is billed from miles driven and driving behavior.

If a year of coverage costs only that minimum, the minimum spread across rides is about $3 to $4 a ride at 2,000 rides a month, and about $0.30 to $0.40 a ride at 20,000 rides a month. The arithmetic is $75,000 and $100,000 divided by 24,000 rides, and the same minimums divided by 240,000 rides. It assumes the premium stops at the minimum. Usage above the minimum costs more. It is an illustration of those published minimums, not a quote.

Ways a broker may price a fleet policy lower, without a promised saving:

- Rate the $1,000,000 coverage on Period 2 and Period 3 miles only.
- Rate the uninsured and underinsured motorist coverage on Period 3 miles only.
- Use telematics or the app's own trip data.
- Show the screening the operator runs. On the California preset the driving-record pull is before the driver starts and then quarterly, with Employer Pull Notice enrollment, and the operator cannot change that cadence. The criminal screen stays at least annual. The software does not turn a preset on from a location.
- Fewer empty miles between accept and pickup, which are Period 2 miles.
- A deductible or a self-insured retention.
- A captive later, at a larger scale. Whether a risk retention group or a captive is viable for a small permit holder is [open question 62](../OPEN_QUESTIONS.md).

## See also

- [Operator settings](../OPERATOR_SETTINGS.md) — the insurance module and the disclosure setting
- [Regional rules](REGIONAL_RULES.md) — the California example preset
- [Compliance modules](COMPLIANCE_MODULES.md) — `us-ca` turns the module on; `none` leaves it off; the region does not fill the amounts
- [Cost engine](COST_ENGINE.md) — how an operator policy becomes fare lines
- [Open questions](../OPEN_QUESTIONS.md) — questions 26 and 60 through 63
- [Decisions](../DECISIONS.md)
