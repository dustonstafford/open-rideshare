# Driver records

This is the record of each driver: the money ledger, the identity fingerprint, and the documents. The shapes below are ordinary records. The default path is Supabase: Postgres, Auth, and Storage, which an operator can run. Sign-in is Supabase Auth. Email and Google are the defaults. Google uses an OAuth client the operator owns. Phone SMS sign-in needs a paid SMS provider. That choice does not say the service is free. Questions 2 and 6 stay open. Question 7 is decided for this data path. Routing is a separate service the operator runs. It does not run inside Supabase. The web app in `apps/web` is the current client. An example deployment still uses Firebase Auth, Firestore, Cloud Storage, and Secret Manager. That example is not the default. On the Spark plan, Cloud Storage and Secret Manager are not available. Both need the Blaze plan, and Blaze asks for a billing account with a card on file. Phone SMS authentication also needs Blaze. The sources are the [Firebase pricing page](https://firebase.google.com/pricing), the [Cloud Storage FAQ](https://firebase.google.com/docs/storage/faqs-storage-changes-announced-sept-2024), and the [Auth limits](https://firebase.google.com/docs/auth/limits). The example does not say any of those services is free. Example paths below are the Firebase names. The same fields fit the default path. See [Self-hosting](SELF_HOSTING.md) and [Routing](ROUTING.md). This is not legal advice.

Insurance records and insurance text in this note apply only while the insurance module is on. While it is off, the software does not ask for a policy, does not store a coverage map, and does not store an operator policy.

Money is an integer number of cents. Timestamps are UTC. Identifiers are strings.

## Records

Seven records hold the data.

| Record | Purpose |
| --- | --- |
| Driver | The account: auth link, status, vehicle make and model |
| Ledger entry | One append-only money event for that driver |
| Document | License, registration, a driver-held policy, background check, or vehicle file |
| Operator policy | An operator-held policy and its bill components. Present only while the insurance module is on |
| Identity fingerprint | The keyed hash used to recognize a returning driver. Server only. Source of truth for the residual |
| Operator residual | A derived cache of a balance that moved to the operator when a driver left |
| Audit entry | Who read or changed a driver record |

In the example deployment the paths are:

- `drivers/{driverId}`
- `drivers/{driverId}/ledger/{entryId}`
- `drivers/{driverId}/documents/{documentId}`
- `operatorPolicies/{policyId}`
- `identityFingerprints/{fingerprint}`
- `identityFingerprints/{fingerprint}/attempts/{attemptId}`
- `operatorResiduals/{residualId}`
- `operatorResiduals/{residualId}/recoveries/{recoveryId}`
- `auditLog/{auditId}`

A relational database uses one table per record, with `driverId` on the child rows. The append-only rule is the same in either store.

Supabase Auth holds the login. The driver's Auth uid is `authUid` on the driver record. The uid is not the license number. The token carries `operatorId`, `role`, and `driverId`. Roles are `driver`, `rider`, `operator_support`, `operator_insurance`, and `operator_admin`. Google sign-in uses the operator's own OAuth client. Email is the other default. Phone SMS uses a paid SMS provider.

## Driver

| Field | Type | Meaning |
| --- | --- | --- |
| `driverId` | string | Record id |
| `operatorId` | string | The local operator |
| `authUid` | string | Login uid in the example deployment |
| `status` | string | `active`, `dormant`, `departed`, or `deleted` |
| `safetyHold` | string | `none`, `flagged`, or `suspended`. A safety report sets `flagged` and leaves the account active. The California zero-tolerance preset sets `suspended` when that complaint is filed. `suspended` blocks going online. It does not close the account |
| `createdAt` | timestamp | When the record was created |
| `dormantAt` | timestamp or null | When the driver became dormant |
| `departedAt` | timestamp or null | When the account was closed |
| `deletedAt` | timestamp or null | When the personal data was erased |
| `vehicleMake` | string | Shown on the booking list |
| `vehicleModel` | string | Shown on the booking list |
| `vehicleYear` | number | Operator and driver |
| `vehicleColor` | string | Used when meeting the car |
| `coverage` | map or null | While the insurance module is on, each period maps to each coverage type, and each type is `driver_primary`, `operator_primary`, or `blocked`. Absent while the module is off |
| `expectedRidesPerPeriod` | int or null | Optional signup guess of rides in a period. Empty uses the network average |
| `windDown` | map or null | `noticeAt`, `intendedRides`, `nonRenewalAt`, and `status` of `scheduled`, `ended`, or `withdrawn`. Empty when there is no notice. Not kept after deletion |
| `checks` | map or null | Present when the operator applied the California background preset. Each entry has `checkedAt` and `dueAt`. The entries are `criminal`, `dmvRecord`, and `epn`. `continuousMonitoring` is a boolean and defaults to false. Absent while that preset is off |

The license plate, the license number, and the policy number are not fields on this record. They live on document records, so a support role that can read the driver record does not receive them. The booking API returns the total fare, the make and model, and the timeline. After a human match, `rider_trip_driver` returns the driver's first name and photo, the vehicle's make, model, and photo, and the plate. The fare list does not. The rider's client has no read on the driver record itself. Collecting a registration card is optional. Training is `training_completed` and `training_completed_on` on the driver profile. There is no certificate. An operator admin records that date. This is research from a legal first pass, not legal advice.

`checks` stores the last date and the due date for the criminal screen, the quarterly driving-record pull, and Employer Pull Notice enrollment. Those dates exist only when the operator applied the preset. The costs of those checks continue while the driver is authorized, including while dormant. They are that driver's per-driver costs. See [Compliance modules](COMPLIANCE_MODULES.md).

The driver record does not store the fingerprint. The fingerprint record is server-only. A client that can read the driver record does not receive the hash.

`coverage` is derived from the fallback chain. For each required type the chain is the driver's verified policy, then the operator's policy, then `blocked`. Unknown verification is `blocked`. See [Regional rules](REGIONAL_RULES.md).

`departed` means the account is closed. The profile still exists. `deleted` means the personal data has been erased. Closing the account sets `departed` and `departedAt` first. Erasure then sets `deleted` and `deletedAt`, removes the profile fields that are personal, and leaves the fingerprint record. A driver can be departed and not yet deleted while erasure is still running.

## Ledger

The ledger is append-only. A balance is the sum of the entries. The software does not store the balance as a number that staff or the driver can edit. A cache of the sum may sit on the driver record. The server updates that cache in the same transaction as the new entry. Rebuilding the sum from the entries must match the cache.

Entries are never updated and never deleted while the account is open. A correction is a new entry.

| Field | Type | Meaning |
| --- | --- | --- |
| `entryId` | string | Record id |
| `driverId` | string | The driver |
| `type` | string | See the types below |
| `amountCents` | int | Signed cents. Positive increases what the driver owes. Negative is a recovery |
| `rideId` | string or null | Set on a per-ride recovery |
| `createdAt` | timestamp | When the entry was appended |
| `idempotencyKey` | string | A retry writes the same entry once |
| `note` | string | Short label, such as the cost type |

Types:

- `onboarding_cost`. A one-time cost, such as a background check, charged to this driver.
- `carry_forward`. Uncovered attributed cost moved onto this driver's later rides.
- `per_ride_recovery`. An amount collected on one of this driver's rides. This includes front-loaded onboarding recovery.
- `adjustment`. A later correction. It does not edit the earlier entry.
- `departed_writeoff`. The remaining balance when the account is closed, while the profile still exists.
- `balance_carried_at_deletion`. The one entry kept with the fingerprint after the other ledger rows are erased. Its amount is the sum of those rows.

Onboarding recovery is the driver's first 5 rides. There is no cap on how much of a carried balance one ride can collect. See [question 40](../OPEN_QUESTIONS.md) and [question 43](../OPEN_QUESTIONS.md).

### Departed, then deleted

`departed` means the account is closed. The profile still exists. The server sets `departedAt`. If a balance remains, it appends `departed_writeoff` for the remaining cents.

`deleted` means the personal data is erased. That step runs after the account is closed. The server sets `deletedAt`. It deletes the document files and the document rows. It replaces the driver's ledger rows with one `balance_carried_at_deletion` entry stored with the fingerprint, so the balance is still a sum. A driver can be departed and not yet deleted while that erasure is still running.

The fingerprint record holds the residual. The sum of the entries kept with the fingerprint is the source of truth. `outstandingBalanceCents` on the fingerprint, and `unrecoveredCents` on the operator residual, are caches of that sum. A reconciliation check compares each cache with the sum. A mismatch is repaired from the sum.

The operator can apply the unrecovered residual to rides as a labeled cost line. That is the bounded exception in [open question 44](../OPEN_QUESTIONS.md). One pool of cents is collected once. Recoveries on other riders' fares, and recoveries on this driver's later rides if they return, both reduce that same sum. A return restores the remaining balance, not the original amount on top of what other rides already paid.

| Field on the residual | Type | Meaning |
| --- | --- | --- |
| `residualId` | string | Record id |
| `fingerprint` | string | The driver identity. Server only |
| `sourceEntryId` | string | The carried entry on the fingerprint |
| `originalCents` | int | The amount moved |
| `unrecoveredCents` | int | Cache of the fingerprint sum. Not a second balance |
| `createdAt` | timestamp | When the account was closed |

Each collection against it is an append-only recovery kept with the fingerprint: `amountCents`, `rideId` or null, `createdAt`.

There is still no fee to join, no fee to be online, and no direct bill to the driver.

## Identity fingerprint

The fingerprint is a keyed hash (HMAC) of the normalized license number and the state code. The raw license number is not the key. The hash function is HMAC-SHA256. A secret key acts as the salt. The key lives in the operator's secret store, readable by the server runtime only. The key is never a field in the database, never in client code, and never in the audit log.

The license number is normalized before the hash by uppercasing it and stripping spaces and punctuation. The state code stays a separate hash input. See [question 51](../OPEN_QUESTIONS.md).

Key rotation keeps old key versions. The license number is re-hashed with the current key on the next login. See [question 50](../OPEN_QUESTIONS.md).

The same normalized license number and state produce the same fingerprint for a given key, so signup can look it up. A random salt stored beside the row would make that lookup fail, so the secret key is the only salt. The document id is the hex fingerprint. Lookup is a single read of that id, not a scan. The driver record does not keep a copy.

The server computes the hash when a license is submitted. Clients never send a precomputed fingerprint as proof of identity.

| Field | Type | Meaning |
| --- | --- | --- |
| `fingerprint` | string | Document id. The hex HMAC |
| `driverId` | string or null | The current driver record, if the account exists |
| `outstandingBalanceCents` | int | Cache of the sum of the entries kept here, including zero |
| `entries` | list | The carried entry and later recoveries. Their sum is the residual |
| `onboarding` | map | The onboarding-cost record described below |
| `updatedAt` | timestamp | Last append that changed the derived fields |

Re-onboarding attempts are append-only rows at `identityFingerprints/{fingerprint}/attempts/{attemptId}` with `at` (timestamp) and `authUid` (string). Re-onboarding is rate-limited. The count and the window are not set.

Signup reads the fingerprint on the server. When one exists, the new login is linked, and the prior balance and onboarding record are restored. Trip history and document files are not restored. They are not part of the kept record. A background check or other verification that the onboarding record still marks valid is reused.

### Onboarding-cost record

| Field | Type | Meaning |
| --- | --- | --- |
| `kind` | string | `background_check` or another one-time onboarding cost |
| `amountCents` | int | The cost attributed to this driver |
| `status` | string | `pending`, `valid`, or `expired` |
| `purchasedAt` | timestamp or null | When the check was bought |
| `validThrough` | timestamp or null | While this is in the future, a new check is not bought |

This map is what account deletion keeps, along with the fingerprint and the outstanding balance. It does not contain the report file.

## Documents

| Field | Type | Meaning |
| --- | --- | --- |
| `documentId` | string | Record id |
| `driverId` | string | The driver |
| `type` | string | `license`, `registration`, `insurance_policy`, `background_check`, or `vehicle` |
| `status` | string | `pending`, `verified`, `rejected`, `expired`, or `replaced` |
| `storagePath` | string | Object path. Empty once the file is deleted |
| `contentType` | string | Such as `image/jpeg` or `application/pdf` |
| `byteSize` | int | Size of the file |
| `uploadedAt` | timestamp | When the file was stored |
| `holder` | string or null | On a driver-held policy: `driver` |
| `periods` | list of string or null | Coverage periods the policy names |
| `coverageTypes` | map or null | Freeform type name to limit in cents, for each period |
| `deductibleCents` | int or null | Deductible |
| `effectiveAt` | timestamp or null | When the policy starts |
| `expiresAt` | timestamp or null | License, registration, policy, or check validity |
| `primaryTypes` | list of string or null | Types the operator marked this policy primary for. Empty uses the default chain, driver first |
| `verifiedAt` | timestamp or null | When staff accepted it |
| `verifiedBy` | string or null | Staff uid |
| `licenseNumber` | string or null | On the license document only |
| `licenseState` | string or null | Issuing state. Used with the normalized number to compute the fingerprint |
| `plate` | string or null | On the registration or vehicle document |

A new upload is a new document row. The old row can become `replaced`. Rows are not overwritten with a different file.

A driver-held policy counts for a type only after the document is uploaded, the structured details are saved, and `status` is `verified`. The details are the periods, the freeform types and limits, and the dates. Until then verification is unknown, and unknown is not covered. The chain then uses that policy, the operator policy, or a block. See [Regional rules](REGIONAL_RULES.md). Whether a permit may rely on the driver's own policy is [open question 54](../OPEN_QUESTIONS.md).

The California section 5433 example preset may ask for an endorsement flag and whether the file names the operator. Those fields exist only when the operator applied that preset. They are not fields on every policy.

A scheduled job marks a document `expired` when `expiresAt` has passed. An expired policy is not proof. The chain runs again. A type the operator policy still meets stays available. A type neither policy meets is blocked. There is no money penalty and no star penalty.

While the account is open, an expired or replaced file is deleted from storage after it no longer counts as proof. The row keeps the type, the status, and the dates. Background-check report files are the exception: do not auto-delete those on expiry until the legal review in [open question 55](../OPEN_QUESTIONS.md) says how long the report itself is kept.

## Operator policy

This record exists only while the insurance module is on. An operator-held policy counts from its structured details. The bill components are required for the cost engine. Uploading the policy file is optional. It is recommended for a claim or an audit.

| Field | Type | Meaning |
| --- | --- | --- |
| `policyId` | string | Record id |
| `operatorId` | string | The operator |
| `holder` | string | `operator` |
| `periods` | list of string | Periods the operator named |
| `coverageTypes` | map | Freeform type name to limit in cents, for each period |
| `deductibleCents` | int or null | Deductible |
| `effectiveAt` | timestamp | When the policy starts |
| `expiresAt` | timestamp | When the policy ends |
| `primaryTypes` | list of string | Types the operator marked this policy primary for |
| `storagePath` | string or null | Optional policy file |
| `billComponents` | list | The cost-engine components below |

Each bill component has a name, an amount in cents, and a basis. The basis is per mile, per minute or hour, per trip, a flat premium, a percentage, a minimum premium, a deposit, a per-claim cost, a fixed fee or tax, or other. A per-mile or per-minute component can name a period. A percentage component names its base. A flat component says whether it is per policy, per vehicle, or per rostered driver. An other component names the cost driver the operator chose. See [Cost engine](COST_ENGINE.md).

## Access control

The rider never reads driver documents, the ledger, the fingerprint, or the residual. The driver reads their own driver record, their own ledger, their own documents, and audit entries about their own record. The driver does not write the ledger, the fingerprint, verification status, or coverage.

Staff are split by role:

- `operator_support` reads driver records and ledgers. Support does not read document records, so support does not see the license number, the plate, or the policy number.
- `operator_insurance` reads and reviews documents and sets verification through the server.
- `operator_admin` reads all of the above.

Clients do not write money, verification, or identity records. Those writes run in trusted server code, which uses the Admin SDK and bypasses the rules below. The rules are the client boundary. They are an example, not a complete production file. Rules need tests before a deploy.

```
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    function signedIn() {
      return request.auth != null;
    }
    function role() {
      return request.auth.token.role;
    }
    function isSelf(driverId) {
      return signedIn()
        && request.auth.token.driverId == driverId
        && role() == 'driver';
    }
    function isSupport() {
      return signedIn() && role() == 'operator_support';
    }
    function isInsurance() {
      return signedIn() && role() in ['operator_insurance', 'operator_admin'];
    }
    function isStaff() {
      return signedIn() && role() in ['operator_support', 'operator_insurance', 'operator_admin'];
    }

    match /drivers/{driverId} {
      allow read: if isSelf(driverId) || isStaff();
      allow write: if false;

      match /ledger/{entryId} {
        allow read: if isSelf(driverId) || isStaff();
        allow write: if false;
      }

      match /documents/{documentId} {
        allow read: if isSelf(driverId) || isInsurance();
        allow write: if false;
      }
    }

    match /operatorPolicies/{policyId} {
      allow read: if isInsurance();
      allow write: if false;
    }

    match /identityFingerprints/{fingerprint} {
      allow read, write: if false;
    }

    match /operatorResiduals/{residualId} {
      allow read: if isStaff();
      allow write: if false;

      match /recoveries/{recoveryId} {
        allow read: if isStaff();
        allow write: if false;
      }
    }

    match /auditLog/{auditId} {
      allow read: if isStaff()
        || (signedIn()
            && role() == 'driver'
            && resource.data.driverId == request.auth.token.driverId);
      allow create, update, delete: if false;
    }
  }
}
```

A rider token matches none of these allows. Missing documents are denied.

Object storage uses the same idea. On the default path that store is Supabase Storage. Client rules allow no read and no write. The server issues a short-lived signed URL after the same checks.

```
rules_version = '2';
service firebase.storage {
  match /b/{bucket}/o {
    match /operators/{operatorId}/drivers/{driverId}/documents/{file} {
      allow read, write: if false;
    }
  }
}
```

## Encryption and files

Traffic uses TLS. The database and object storage encrypt data at rest with the provider's keys. A customer-managed key is an operator deployment choice. This design does not require one.

The HMAC key is the exception that must stay out of the data store. It is in the secrets manager.

Document files live in object storage at `operators/{operatorId}/drivers/{driverId}/documents/{documentId}`. The server returns a signed URL that lasts a few minutes. The URL is not stored on the document row. Upload URLs are minted for the signed-in driver, for that driver's own path, with a size limit and an allowed content type. Download URLs for a document are minted for the driver and for insurance staff.

The plate and the policy file are not placed on the booking response. The booking view stays the total fare, the make and model, and the timeline.

## Retention and deletion

Closing the account is the departed step. Erasing the data is the deleted step, and it follows.

When the driver deletes the account, the server:

- Sets `departed` and `departedAt`, then `deleted` and `deletedAt` when erasure finishes.
- Deletes document files for that driver from storage. A background-check report file waits on [open question 55](../OPEN_QUESTIONS.md) before that deletion is treated as settled.
- Deletes the document rows.
- Collapses the ledger rows into one `balance_carried_at_deletion` entry kept with the fingerprint. The balance is still the sum of the entries kept there.
- Removes the personal profile fields. The fingerprint is not copied onto a client-readable record.
- Keeps the identity fingerprint, that carried entry, and the onboarding-cost record.
- Deletes the wind-down notice with the profile. It is not part of the kept set.
- Appends an audit entry that the account was deleted, without the license number and without file contents.

That kept set is the minimum. The privacy notice discloses it under a fraud and security-prevention basis. See [Privacy](PRIVACY.md).

Whether a CCPA or CPRA deletion exception covers that kept set, and how long a background-check report must be kept under the FCRA or the California Investigative Consumer Reporting Agencies Act, is [open question 55](../OPEN_QUESTIONS.md). This design does not answer those questions. If counsel later requires a longer hold on a background-check report, the report-file deletion above waits on that answer.

A driver who signs up again with the same license number and state hits the same fingerprint. The balance and the onboarding record come back. Rate-limit attempts come back with them, because those rows live under the fingerprint.

## Audit log

Every staff read of a document, every verification decision, every ledger append, every residual recovery, and every account deletion appends an audit entry. Audit entries are append-only.

| Field | Type | Meaning |
| --- | --- | --- |
| `auditId` | string | Record id |
| `at` | timestamp | When it happened |
| `actorUid` | string | Who did it |
| `actorRole` | string | The role on the token |
| `action` | string | Such as `document_read`, `document_verified`, `ledger_append`, `account_deleted` |
| `driverId` | string or null | The driver affected |
| `targetPath` | string | The record path, not the file bytes |

The audit entry does not store the license number, the policy number, the HMAC key, or a copy of the file. How long audit entries are kept is part of [open question 55](../OPEN_QUESTIONS.md), because an entry can still be personal data.

## Indexes

The fingerprint lookup is a read by document id. It does not need a secondary index.

Other lookups:

- `drivers` where `authUid` is equal. Single-field index.
- `drivers` where `status` is equal. Single-field index.
- Collection group `documents` where `status` is `verified` and `expiresAt` is below a time. Composite index for the expiry job.
- `ledger` under a driver, ordered by `createdAt`. Subcollection order.

## Rough storage cost

These figures are a sketch of the Firebase example, not a quote, and not the Supabase price list. They use published Firestore and Cloud Storage list prices only to show that stored bytes are small. The Spark plan cannot run this sketch, because Cloud Storage and Secret Manager need Blaze. List prices move. The sketch uses about $0.18 per GiB-month for stored document data and about $0.02 per GB-month for standard object storage, and it assumes one active driver with:

- About 20 KB for the driver record, document rows, and fingerprint
- About 100 KB of ledger for a year of rides
- About 6 MB of files (license photo, registration, policy PDF, vehicle photo)

Database storage for that driver is about 0.00012 GB, on the order of $0.00002 per month at the document-store rate above. File storage is about 0.006 GB, on the order of $0.0001 per month. Together, stored bytes are well under one cent per driver per month.

Writes cost more than those stored bytes and are still small at this size. A handful of ledger writes per ride, at about $0.18 per 100,000 document writes, is a fraction of a cent per ride. Reading files through signed URLs adds storage egress, which depends on how often someone opens a document. The expiry job should query documents that are about to expire, not download the files.

## See also

- [Privacy](PRIVACY.md) — what account deletion keeps, and the privacy notice
- [Driver flow](DRIVER_FLOW.md) — identity, dormancy, and checks
- [Regional rules](REGIONAL_RULES.md) — both kinds of coverage on one network, and the fare example
- [Cost engine](COST_ENGINE.md) — which insurance costs land on which driver's fares
- [Open questions](../OPEN_QUESTIONS.md) — permit proof, and the retention review
- [Decisions](../DECISIONS.md)
