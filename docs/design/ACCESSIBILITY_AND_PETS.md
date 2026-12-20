# Accessibility and pets

A service animal is not a pet. A wheelchair-accessible vehicle is not a folding wheelchair. The operator does not set a car limit or a driver-age limit. Those rules are in [Regional rules](REGIONAL_RULES.md). A saved ride is a reminder. It is not a completed trip, and it does not add a fee. This note is not a coverage opinion and it is not legal advice.

## Service animals

The product rule is fixed. A driver cannot opt out of a service animal. The rider is not charged extra for one. There is no pet fee and no cleaning fee on a service animal. The animal does not filter the driver list. A rider may note that a service animal is coming. The ride is still offered to every driver who otherwise matches.

The texts below are the sources. They do not all use the same definition. Which one binds a driver is [open question 64](../OPEN_QUESTIONS.md).

The Department of Justice rule for places of public accommodation, [28 CFR 36.104](https://www.ecfr.gov/current/title-28/section-36.104), defines a service animal as a dog individually trained to do work or perform tasks for a person with a disability. The same section says a dog whose only role is crime deterrence or emotional support is not a service animal. [28 CFR 36.302(c)](https://www.ecfr.gov/current/title-28/section-36.302) says a public accommodation generally modifies its rules to allow the service animal. It says the person is not charged a surcharge, even where pets pay a fee. It allows a charge for damage the animal causes, where the place charges other people for damage they cause. It allows two questions: whether the animal is required because of a disability, and what work or task it is trained to perform. It says the place does not require documentation. It also says a miniature horse that is individually trained is a reasonable modification, after the factors in that paragraph. Whether a transportation network company is a public accommodation under that rule is part of question 64.

The Department of Transportation rule, [49 CFR 37.3](https://www.ecfr.gov/current/title-49/section-37.3), defines a service animal as any guide dog, signal dog, or other animal individually trained to work or perform tasks. [49 CFR 37.167(d)](https://www.ecfr.gov/current/title-49/section-37.167) says a transit entity permits the service animal to accompany the person. The Federal Transit Administration says that rule is for transit entities, and that an animal whose only function is comfort is not a service animal under it. Whether that rule binds a transportation network company is part of question 64. The page is [FTA's service-animal questions](https://www.transit.dot.gov/regulations-and-guidance/civil-rights-ada/frequently-asked-questions).

[California Civil Code section 54.1](https://leginfo.legislature.ca.gov/faces/codes_displaySection.xhtml?lawCode=CIV&sectionNum=54.1) says people with disabilities have full and equal access to public conveyances and modes of transportation. [Section 54.2](https://leginfo.legislature.ca.gov/faces/codes_displaySection.xhtml?lawCode=CIV&sectionNum=54.2) says a person with a disability has the right to be accompanied by a guide dog, signal dog, or service dog, especially trained for that purpose, in the places named in section 54.1, without an extra charge. The person is liable for damage the dog does. The section also covers people training those dogs, on the terms written there.

The CPUC's [overview of transportation network companies](https://www.cpuc.ca.gov/-/media/cpuc-website/about-cpuc/documents/transparency-and-reporting/fact_sheets/overviewoftncs.pdf) says drivers must not discriminate against passengers based on disability or on the use of a bona fide service animal. That fact sheet is a commission summary. It is not a statute.

The app does not collect a certificate, a vest, or a registration. It does not ask the two questions in 28 CFR 36.302(c)(6). Whether a driver may ask those questions, and whether a driver may refuse an animal that is out of control or not housebroken, is [open question 65](../OPEN_QUESTIONS.md).

An emotional support animal is not given a service-animal flag in this design. Until question 64 is answered, it is a pet, and the pet filter applies.

## Pets

Accepting pets is a driver setting. The default is no. A ride with a pet is offered only to a driver who accepts pets. The operator cannot turn that filter off or on for the driver.

The driver sets a pet fee as a flat amount for the ride. The default is 0. It is driver money, on the driver line. It is inside the total the rider sees. It locks when the rider books. It is not an operator fee and it does not appear on the operator cost report as operator revenue. A service animal never triggers it. That is [question 68](../OPEN_QUESTIONS.md).

The driver may set a per-ride cleaning cap. The default is unset, which means no cleaning charge can be applied. When the driver sets a cap, the rider sees it before booking a pet ride, next to the locked fare, and it locks with the booking. The most that pet ride can charge is the locked fare plus that cap. The cap is not added to the fare until the photos below apply it.

After dropoff, the cap is charged automatically when the driver uploads photos of a pet mess and those photos were taken within a short window after dropoff. The rider does not confirm the charge first. The charge is the cap the rider already saw. It cannot be higher. The length of the window is not set. Photos taken outside that window do not apply the charge. A ride with no photos does not apply the charge.

The charge is driver money, on the driver line. It is the cleaning fee already excluded from the wage comparison. It is on the receipt. It is never applied for a service animal.

The rider can dispute the charge. The operator reviews the photos and the dispute and decides whether the charge stays. If the operator removes it, that amount goes back to the rider and does not stay with the driver. That is [question 69](../OPEN_QUESTIONS.md).

No pet fee and no cleaning cap is attached to a saved ride. A saved ride is not a booking. See [Rider flow](RIDER_FLOW.md).

## Wheelchair-accessible vehicles

A wheelchair-accessible vehicle is a vehicle a rider needs when a wheelchair does not fold into a standard car. The driver marks that fact on the vehicle. The mark is not an operator limit on year, age, make, model, or door count. The operator cannot require every vehicle to be accessible, and cannot forbid one that is.

A rider can request a wheelchair-accessible vehicle. The list then shows only vehicles with that mark. A rider can instead say they have a folding wheelchair. That is a different request. It filters to drivers who can carry and help stow the rider's own chair. That driver setting defaults to yes. It is not required of every car. The driver can turn it off. That is [question 66](../OPEN_QUESTIONS.md). This is research from a legal first pass, not legal advice.

California's TNC Access for All Act is [SB 1376](https://leginfo.legislature.ca.gov/faces/billNavClient.xhtml?bill_id=201720180SB1376) (Hill, 2018). The program is [Public Utilities Code section 5440.5](https://leginfo.legislature.ca.gov/faces/codes_displaySection.xhtml?lawCode=PUC&sectionNum=5440.5). The statute tells the commission to set a per-trip fee of at least five cents on trips that originate in a selected geographic area, with a higher fee allowed where the cost of wheelchair-accessible service requires it. It says the company charges customers the full fee and remits it quarterly. It says the company may offset a quarter's remittance by the amount spent that quarter to improve wheelchair-accessible service in that area, if it shows drivers with those vehicles on the platform, improved service including reasonable response times, outreach to disability communities, and a full accounting. It says an exemption from the fee for the next year depends on a level of service the commission sets, including response times for 80 percent of requested wheelchair-accessible trips within a time the commission sets for that area. The money goes to the TNC Access for All Fund and is distributed to access providers.

The commission's [news release on Decision 19-06-033](https://www.cpuc.ca.gov/news-and-updates/all-news/ten-cent-access-for-all-fee-assessed-on-tnc-trips) says that decision set the fee at ten cents per completed trip. The commission's [January 2026 program overview](https://www.cpuc.ca.gov/-/media/cpuc-website/divisions/consumer-protection-and-enforcement-division/documents/tlab/accessforall/afa-access-for-all-overview-and-requirements-v16-clean.pdf) still states ten cents per trip, and it says each county is a geographic area. The [fee-statement page](https://www.cpuc.ca.gov/tncaccessforallfund/), which still posts 2026 forms, says the same ten cents, and it says the fund is for non-folding wheelchair users who need a wheelchair-accessible vehicle. The Q3 2025 fee statement form on that program shows a rate of $0.10. Those are the commission's figures, not a quote from this project.

[Decision 20-03-007](https://docs.cpuc.ca.gov/PublishedDocs/Published/G000/M329/K472/329472459.PDF) set the offset and exemption process and response-time standards by county. An exemption in that decision requires 80 percent of completed wheelchair-accessible trips to meet the Level 2 response time for that county, for four consecutive quarters. The January 2026 overview names later decisions that changed pieces of the program: D.21-03-005 on what counts as on-demand, D.21-11-004 on offset eligibility, including that wheelchair-accessible fare revenue is not an eligible expense, and D.23-02-024 on pre-scheduled trips and reporting. The county minute table is in those decisions. This note does not copy it. Putting those minutes into the software is [open question 70](../OPEN_QUESTIONS.md).

The fee is collected on a completed trip. A saved ride that nobody books is not a completed trip. The ten cents is an operator line, labeled Access for All, passed to the rider, and remitted to the commission. It is not driver earnings. It is not the operator margin. The public cost report shows the amount collected and the amount remitted. The software adds the line only when the operator applies the California example preset. The amount is not editable. The software does not turn the line on from a location. Whether a permitted company owes the fee even when this preset is off is [open question 67](../OPEN_QUESTIONS.md).

A small operator keeps the cost low by passing the ten cents through, by marking vehicles that are already wheelchair accessible, and by partnering with a local access provider instead of buying a fleet. The Access Fund exists to pay access providers who run on-demand wheelchair-accessible service. Whether remitting the fee and partnering meets the company's own duty, without the company operating those vehicles, is question 67. This is not legal advice.

## See also

- [Operator settings](../OPERATOR_SETTINGS.md) — the pet settings and the Access for All line
- [Rider flow](RIDER_FLOW.md) — the request and the list
- [Driver flow](DRIVER_FLOW.md) — the driver flags
- [Regional rules](REGIONAL_RULES.md) — the California example preset
- [Pricing](PRICING.md) — the driver line and the locked total
- [Cost engine](COST_ENGINE.md) — a per-trip statutory fee
- [Open questions](../OPEN_QUESTIONS.md) — questions 64 through 70
- [Decisions](../DECISIONS.md)
