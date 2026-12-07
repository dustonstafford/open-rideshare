// Run with: node fare.test.js
var Fare = require("./fare.js");
var failed = 0;

function assert(cond, msg) {
  if (!cond) {
    failed += 1;
    console.error("FAIL:", msg);
  }
}

function close(a, b, msg) {
  assert(Math.abs(a - b) < 1e-6, msg + " (got " + a + ", want " + b + ")");
}

function near(a, b, tol, msg) {
  assert(Math.abs(a - b) <= tol, msg + " (got " + a + ", want " + b + ")");
}

// One mile north comes back as about one mile.
var origin = { lat: 32.745, lng: -117.129 };
var north = Fare.destination(origin, 1, 0);
near(Fare.haversineMiles(origin, north), 1, 0.0001, "1 mile north");

// Zone edge: inside is 0. Five miles north of a 2-mile zone is 3 miles out.
var zone = { center: origin, radius: 2 };
close(Fare.distanceToZoneEdge(origin, zone), 0, "inside zone");
var five = Fare.destination(origin, 5, 0);
near(Fare.distanceToZoneEdge(five, zone), 3, 0.0001, "5 miles out, radius 2");

// Doc example: start 8 miles out, dropoff 10 miles out, rider pays 2.
var driverPos = Fare.destination(origin, 10, 0);
var drop = Fare.destination(origin, 12, 0);
var startDist = Fare.distanceToZoneEdge(driverPos, zone);
var dropDist = Fare.distanceToZoneEdge(drop, zone);
near(startDist, 8, 0.001, "start distance 8");
near(dropDist, 10, 0.001, "dropoff distance 10");
near(Fare.extraDistance(startDist, dropDist), 2, 0.001, "extra is 2");
near(Fare.extraDistance(8, 3), 0, 0, "closer dropoff is 0");

// Quote: $1.00 / mile, $0.20 / minute, Q16 off, no minimum.
// Occupied 2 miles, pickup 0.5 miles, extra 2.
var q = Fare.quoteFromMiles({
  perMile: 1,
  perMinute: 0.2,
  minimumFare: null,
  emptyPerMile: 1,
  separateEmptyRate: false,
  emptyPerMinute: false,
  earningsFloor: null,
  occupiedMiles: 2,
  pickupMiles: 0.5,
  startDist: 8,
  dropDist: 10,
});
near(q.extra, 2, 0.001, "quote extra");
close(q.milePart, 2, "return miles at $1");
close(q.timePart, 0, "no time part when Q16 is off");
close(q.returnCharge, 2, "return charge $2");
close(q.pickupCharge, 0.5, "pickup per mile only");
var occMin = Fare.cityMinutes(2);
near(q.occupied, Fare.roundMoney(2 * 1 + occMin * 0.2), 0.001, "occupied fare");

// Q16 on: time part uses the extra minutes only, not the full drive.
var qTime = Fare.quoteFromMiles({
  perMile: 0.5,
  perMinute: 0.1,
  minimumFare: null,
  emptyPerMile: 0.5,
  separateEmptyRate: false,
  emptyPerMinute: true,
  earningsFloor: null,
  occupiedMiles: 6,
  pickupMiles: 0,
  startDist: 0,
  dropDist: 6,
});
var expectMin = Fare.returnMinutes(6, 6);
near(qTime.returnMin, expectMin, 1e-6, "return minutes are the extra drive");
close(qTime.milePart, 3, "6 miles at $0.50");
close(qTime.timePart, Fare.roundMoney(expectMin * 0.1), "time part dollars");
// Doc weighting example is 6 miles at $0.50 and 12 minutes at $0.10.
var mileShare = 3 / 4.2;
var timeShare = 1.2 / 4.2;
near(mileShare, 0.7142857, 0.001, "distance share about 71%");
near(timeShare, 0.285714, 0.001, "time share about 29%");

// Separate empty rate (open question 14) does not change the occupied rate.
var qSep = Fare.quoteFromMiles({
  perMile: 1,
  perMinute: 0,
  minimumFare: null,
  emptyPerMile: 0.4,
  separateEmptyRate: true,
  emptyPerMinute: false,
  earningsFloor: null,
  occupiedMiles: 3,
  pickupMiles: 2,
  startDist: 0,
  dropDist: 1,
});
close(qSep.occupied, 3, "occupied uses the normal rate");
close(qSep.pickupCharge, 0.8, "pickup uses the empty rate");
close(qSep.returnCharge, 0.4, "return miles use the empty rate");

// Minimum fare lifts the total and does not change the hold.
var qMin = Fare.quoteFromMiles({
  perMile: 1,
  perMinute: 0,
  minimumFare: 8,
  emptyPerMile: 1,
  separateEmptyRate: false,
  emptyPerMinute: false,
  earningsFloor: null,
  occupiedMiles: 3,
  pickupMiles: 1,
  startDist: 0,
  dropDist: 2,
});
close(qMin.sum, 6, "sum before minimum");
close(qMin.total, 8, "minimum lifts the total");
close(qMin.returnCharge, 2, "hold stays the return");
close(qMin.minimumLift, 2, "lift is the gap");

// Earnings floor lifts a fare that is still short. A higher fare stands.
var qFloor = Fare.quoteFromMiles({
  perMile: 1,
  perMinute: 0,
  minimumFare: null,
  emptyPerMile: 1,
  separateEmptyRate: false,
  emptyPerMinute: false,
  earningsFloor: 15,
  occupiedMiles: 4,
  pickupMiles: 1,
  startDist: 0,
  dropDist: 0,
});
close(qFloor.total, 15, "floor raises the quote");
var qAbove = Fare.quoteFromMiles({
  perMile: 2,
  perMinute: 0,
  minimumFare: null,
  emptyPerMile: 2,
  separateEmptyRate: false,
  emptyPerMinute: false,
  earningsFloor: 5,
  occupiedMiles: 4,
  pickupMiles: 1,
  startDist: 0,
  dropDist: 0,
});
close(qAbove.total, 10, "fare already above the floor stands");

// Chain takes the return off and leaves the rest.
var chained = Fare.chainRemoveReturn(qMin);
close(chained.returnCharge, 0, "chain drops the return");
close(chained.total, 6, "locked total minus the return");
close(chained.returnRemoved, 2, "removed amount");

// p^k table. Halfway at k=2 is 25%.
close(Fare.progress(2, 1), 0.5, "halfway");
close(Fare.partPay(1, 0.5, 2), 0.25, "k=2 halfway is 25%");
near(Fare.partPay(1, 0.25, 2), 0.0625, 1e-9, "25% of the way, k=2");
near(Fare.partPay(1, 0.75, 2), 0.5625, 1e-9, "75% of the way, k=2");
near(Fare.partPay(1, 0.9, 2), 0.81, 1e-9, "90% of the way, k=2");
near(Fare.partPay(1, 0.5, 1.5), Math.pow(0.5, 1.5), 1e-9, "k=1.5 halfway");
near(Fare.partPay(1, 0.5, 3), 0.125, 1e-9, "k=3 halfway");
close(Fare.progress(2, 2), 0, "never closer is 0");
close(Fare.progress(2, 0), 1, "back at the start distance is 1");

// Closest point survives driving away. Minutes spent do not raise time progress.
var hold = Fare.evaluateHold({
  extra: 2,
  milePart: 2,
  timePart: 1.2,
  k: 2,
  cushionPct: 20,
  startTimeMin: 10,
  elapsedMin: 40,
  distanceLeftNow: 2,
  timeLeftNow: 10,
  bestLeft: 1,
  bestTimeLeft: 4,
  forfeited: false,
});
close(hold.bestLeft, 1, "closer point kept");
close(hold.pMile, 0.5, "mile p from the closest point");
close(hold.pTime, 0.6, "time p from predicted time left, not the clock");
near(hold.earnedMile, 0.5, 1e-9, "25% of the mile part");
near(hold.earnedTime, 1.2 * Math.pow(0.6, 2), 1e-9, "time part uses its own p");
assert(hold.status === "partial", "past the deadline without arriving is partial");
near(hold.deadlineMin, 12, 1e-9, "cushion is 20% of predicted time and is only the deadline");

// Reaching the start distance inside the deadline is full pay.
var full = Fare.evaluateHold({
  extra: 2,
  milePart: 2,
  timePart: 1,
  k: 2,
  cushionPct: 20,
  startTimeMin: 10,
  elapsedMin: 3,
  distanceLeftNow: 0,
  timeLeftNow: 0,
  bestLeft: 2,
  bestTimeLeft: 10,
  forfeited: false,
});
assert(full.status === "earned", "back in time");
close(full.earned, 3, "full return");
close(full.released, 0, "nothing released");

// Manual offline forfeits.
var lost = Fare.evaluateHold({
  extra: 2,
  milePart: 2,
  timePart: 0,
  k: 2,
  cushionPct: 0,
  startTimeMin: 5,
  elapsedMin: 1,
  distanceLeftNow: 0,
  timeLeftNow: 0,
  bestLeft: 0,
  bestTimeLeft: 0,
  forfeited: true,
});
assert(lost.status === "forfeited", "forfeit");
close(lost.earned, 0, "forfeit pays nothing");

// A booking point is used as the closest point, even if a closer one existed before.
var atBook = Fare.payoffAtPoint({
  extra: 4,
  startDist: 0,
  distToTarget: 1,
  milePart: 4,
  timePart: 0,
  k: 2,
  cushionPct: 0,
  startTimeMin: 8,
  elapsedMin: 2,
});
close(atBook.bestLeft, 1, "booking point distance left");
close(atBook.pMile, 0.75, "75% back");
near(atBook.earnedMile, 4 * 0.5625, 1e-9, "k=2 at 75%");

// Match rules.
var threshold = 3;
assert(
  Fare.canMatch(
    { reviewCount: 11, stars: 4.7, minStars: 4, acceptNewDrivers: true },
    { reviewCount: 40, stars: 4.9, minStars: 4, acceptNewRiders: true },
    threshold
  ),
  "both established and above the minimums"
);
assert(
  !Fare.canMatch(
    { reviewCount: 11, stars: 4.7, minStars: 4.8, acceptNewDrivers: true },
    { reviewCount: 15, stars: 4.6, minStars: null, acceptNewRiders: true },
    threshold
  ),
  "established driver below the rider minimum is hidden"
);
assert(
  Fare.canMatch(
    { reviewCount: 11, stars: 4.7, minStars: 4.8, acceptNewDrivers: true },
    { reviewCount: 0, stars: null, minStars: null, acceptNewRiders: true },
    threshold
  ),
  "new driver bypasses the star minimum when the toggle is on"
);
assert(
  !Fare.canMatch(
    { reviewCount: 11, stars: 4.7, minStars: null, acceptNewDrivers: false },
    { reviewCount: 1, stars: null, minStars: null, acceptNewRiders: true },
    threshold
  ),
  "new driver hidden when accept-new is off"
);
assert(
  !Fare.canMatch(
    { reviewCount: 0, stars: null, minStars: null, acceptNewDrivers: true },
    { reviewCount: 9, stars: 4.7, minStars: null, acceptNewRiders: false },
    threshold
  ),
  "new rider needs the driver to accept new riders"
);
assert(
  Fare.canMatch(
    { reviewCount: 0, stars: null, minStars: null, acceptNewDrivers: true },
    { reviewCount: 9, stars: 4.2, minStars: 4.9, acceptNewRiders: true },
    threshold
  ),
  "new rider bypasses the driver's star minimum"
);
assert(
  !Fare.canMatch(
    { reviewCount: 0, stars: null, minStars: 5, acceptNewDrivers: true },
    { reviewCount: 9, stars: 4.2, minStars: null, acceptNewRiders: true },
    threshold
  ),
  "a new rider still does not see an established driver below the rider's own minimum"
);

// Review responses.
var manual = { automatic: false, starsWritten: 2, stars: null, counts: false, removed: false, status: "pending" };
var confirmed = Fare.applyResponse(manual, "confirm");
assert(confirmed.counts && confirmed.stars === 2, "confirm counts");
var declined = Fare.applyResponse(manual, "decline");
assert(!declined.counts && declined.stars == null && declined.status === "declined", "decline does not count");
var na = Fare.applyResponse(manual, "na");
assert(!na.counts && na.status === "na", "N/A is treated like decline");
var silent = Fare.applyResponse(manual, "noresponse");
assert(silent.counts && silent.stars === 2, "no response counts");
var auto = { automatic: true, starsWritten: 1, stars: 1, counts: true, removed: false, status: "open" };
var autoDeclined = Fare.applyResponse(auto, "decline");
assert(autoDeclined.counts && autoDeclined.stars === 1, "automatic review stays after decline");
var glitch = Fare.applyResponse(auto, "glitch");
assert(glitch.removed && !glitch.counts, "a logged glitch removes an automatic review");
var manualGlitch = Fare.applyResponse(manual, "glitch");
assert(!manualGlitch.removed, "a glitch log does not remove a review a person wrote");

var summary = Fare.starSummary([
  { removed: false, counts: true, stars: 5, automatic: false, status: "confirmed" },
  { removed: false, counts: false, stars: null, automatic: false, status: "declined" },
  { removed: false, counts: true, stars: 1, automatic: true, status: "declined" },
]);
near(summary.avg, 3, 1e-9, "average includes the automatic 1 and skips the decline");
close(summary.declined, 1, "one declined manual review");

// Cost calculator: $20,000 over 200,000 miles is $0.10. Empty miles are not in the rate.
var cost = Fare.trueCostPerMile({
  carPrice: 20000,
  resale: 5000,
  useResale: false,
  lifetimeMiles: 200000,
  fuelPrice: 0,
  mpg: 30,
  maintenancePerMile: 0,
  yearlyFixed: 0,
  yearlyMiles: 10000,
  earningsWanted: 0,
});
close(cost.car, 0.1, "founder car example");
close(cost.suggested, 0.1, "suggestion is cost plus the earnings the driver wants");

// Mutual cancel mid-ride is distance and time so far, no return.
close(Fare.mutualCharge(1, 0.2, 3, 10), 5, "3 miles and 10 minutes");

// Clock-off blocks a ride that gets home late and allows one that does not.
assert(Fare.clockOffBlocks(40, 30), "late");
assert(!Fare.clockOffBlocks(20, 30), "on time");
assert(!Fare.clockOffBlocks(40, null), "no clock-off set");

// k bounds used by the mockup operator control.
assert(Fare.clamp(1, 1.25, 4) === 1.25, "k lower bound");
assert(Fare.clamp(5, 1.25, 4) === 4, "k upper bound");

if (failed) {
  console.error(failed + " failed");
  process.exit(1);
}
console.log("fare.test.js ok");
