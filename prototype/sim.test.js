// Run with: node sim.test.js
var Sim = require("./sim.js");
var Fare = require("./fare.js");
var failed = 0;

function assert(cond, msg) {
  if (!cond) {
    failed += 1;
    console.error("FAIL:", msg);
  }
}

function near(a, b, tol, msg) {
  if (!(Math.abs(a - b) <= tol)) {
    failed += 1;
    console.error("FAIL:", msg, "(got " + a + ", want " + b + ")");
  }
}

function ride() {
  return Sim.servingRide("alex") || Sim.incomingRide("alex") || Sim.state.rides[0];
}

Sim.reset();
Sim.state.q.emptyPerMinute = false;
Sim.loadScenario("extra");
var q = Sim.quoteAlex();
near(q.startDist, 8, 0.02, "start distance is 8");
near(q.dropDist, 10, 0.02, "dropoff distance is 10");
near(q.extra, 2, 0.02, "extra distance is 2");
near(q.returnCharge, 2, 0.02, "return charge is $2 at $1/mile");
assert(q.timePart === 0, "time part is off");
assert(Sim.state.list.some(function (row) { return row.id === "alex"; }), "Alex is on the rider list");

var booked = Sim.book("alex");
assert(booked.ok, "booked");
assert(ride().status === "grace", "auto-accept opens the grace window");
assert(Sim.state.paused, "clock pauses for the decline");
Sim.driverCancel(ride());
assert(ride().endReason === "grace", "decline ends inside the window");
assert(Sim.state.cancelStreak === 0, "grace decline does not count toward offline");
assert(Sim.state.reviews.length === 0, "no review for a grace decline");

Sim.loadScenario("extra");
Sim.book("alex");
Sim.letGraceEnd();
assert(Sim.servingRide("alex").status === "toPickup", "the ride stands after the window");
var locked = Sim.servingRide("alex").quote.total;
Sim.saveRates({ perMile: 9, perMinute: 9, minimumFare: null, emptyPerMile: 9 });
assert(Sim.servingRide("alex").quote.total === locked, "a booked ride keeps its price");
assert(Sim.quoteAlex().perMile === 1, "new rates are not live yet");
Sim.jump(31);
assert(nearOk(Sim.driver("alex").perMile, 9), "rates go live after 30 seconds");

function nearOk(a, b) {
  return Math.abs(a - b) < 1e-9;
}

Sim.loadScenario("extra");
Sim.state.q.emptyPerMinute = false;
Sim.driver("alex").perMile = 1;
Sim.driver("alex").perMinute = 0.2;
Sim.book("alex", { skipGrace: true, force: true, confirmed: true });
Sim.skipToDropoff();
var holdRide = Sim.servingRide("alex");
assert(holdRide.status === "return", "return hold is open");
near(holdRide.hold.extra, 2, 0.02, "hold extra is 2");
near(holdRide.quote.returnCharge, 2, 0.02, "held amount is $2");
var before = Sim.holdView(holdRide, Sim.driver("alex"));
assert(before.pMile < 0.01, "p starts at 0 at the dropoff");
Sim.state.driveMode = "return";
var guard = 0;
while (Sim.servingRide("alex") && Sim.holdView(Sim.servingRide("alex"), Sim.driver("alex")).pMile < 0.5 && guard < 400) {
  Sim.advance(5);
  guard += 1;
}
holdRide = Sim.servingRide("alex");
assert(holdRide && holdRide.status === "return", "still on the return at halfway");
var mid = Sim.holdView(holdRide, Sim.driver("alex"));
near(mid.pMile, 0.5, 0.08, "halfway progress");
near(mid.pMilePow, mid.pMile * mid.pMile, 0.02, "payout uses p^k");
near(mid.earnedMile, holdRide.hold.milePart * mid.pMilePow, 0.05, "mile pay is the part times p^k");
var awayFrom = mid.pMile;
Sim.state.driveMode = "away";
Sim.advance(30);
var afterAway = Sim.holdView(Sim.servingRide("alex"), Sim.driver("alex"));
assert(afterAway.pMile + 0.02 >= awayFrom, "driving away does not erase the closest point");

// Booking during the return uses the booking point.
Sim.loadScenario("hold");
Sim.state.q.emptyPerMinute = false;
var ret = Sim.servingRide("alex");
assert(ret && ret.status === "return", "hold scenario starts at the return");
Sim.state.driveMode = "return";
Sim.advance(40);
ret = Sim.servingRide("alex");
var dNow = Fare.distanceToTarget(Sim.driver("alex").pos, ret.hold.target);
var expect = Fare.payoffAtPoint({
  extra: ret.hold.extra,
  startDist: ret.hold.startDist,
  distToTarget: dNow,
  milePart: ret.hold.milePart,
  timePart: ret.hold.timePart,
  k: Sim.state.op.k,
  cushionPct: ret.hold.cushionPct,
  startTimeMin: ret.hold.startTimeMin,
  elapsedMin: 1,
});
var chain = Sim.book("alex", {
  riderId: "riley",
  force: true,
  confirmed: true,
  pickup: Fare.destination(Sim.driver("alex").pos, 0.2, 90),
  dropoff: Fare.destination(Sim.driver("alex").pos, 1, 0),
});
assert(chain.ok, "booked during the return: " + (chain.error || ""));
var finished = Sim.state.rides.filter(function (r) { return r.endReason === "done" && r.hold; })[0];
assert(finished, "the first ride settled");
near(finished.hold.frozen.earned, expect.earned, 0.15, "payoff matches the booking point");
assert(Sim.incomingRide("alex").status === "grace", "the next ride still has a grace window");

Sim.loadScenario("inside");
var inside = Sim.quoteAlex();
near(inside.startDist, 0, 0.02, "inside start is 0");
near(inside.extra, 3, 0.05, "outside dropoff is the whole way back");

Sim.loadScenario("closer");
var closer = Sim.quoteAlex();
assert(closer.extra < 0.05, "closer dropoff has no extra");
assert(closer.returnCharge === 0, "no return charge");

Sim.loadScenario("home");
var home = Sim.quoteAlex();
assert(home.targetKind === "home", "target is home");
assert(home.extra > 1, "home return is the extra distance");
Sim.driver("alex").headingHome = false;
var zone = Sim.quoteAlex();
assert(zone.targetKind === "zone", "heading home off uses the zone");
assert(zone.extra < 0.05, "that dropoff has no zone return");
assert(Sim.driver("alex").clockOff == null, "clock-off stayed off");

Sim.loadScenario("clock");
var clockWhy = Sim.explainOffer(Sim.driver("alex"), Sim.rider("jordan"), Sim.state.trip.pickup, Sim.state.trip.dropoff);
assert(clockWhy && clockWhy.indexOf("Clock-off") === 0, "clock-off withholds the trip: " + clockWhy);
assert(!Sim.driver("alex").headingHome, "clock-off did not turn heading home on");
var here = { lat: Sim.driver("alex").pos.lat, lng: Sim.driver("alex").pos.lng, name: "Here" };
Sim.state.trip.pickup = here;
Sim.state.trip.dropoff = here;
var shortWhy = Sim.explainOffer(Sim.driver("alex"), Sim.rider("jordan"), here, here);
assert(shortWhy == null, "a short trip is still offered: " + shortWhy);

Sim.loadScenario("both");
assert(Sim.driver("alex").headingHome, "heading home on");
assert(Sim.driver("alex").clockOff != null, "clock-off on");
var bothWhy = Sim.explainOffer(Sim.driver("alex"), Sim.rider("jordan"), Sim.state.trip.pickup, Sim.state.trip.dropoff);
assert(bothWhy && bothWhy.indexOf("Clock-off") === 0, "both on still withholds a late ride");
var bothQuote = Sim.quoteAlex();
assert(bothQuote.targetKind === "home", "both on prices toward home");

// Two cancels put Alex offline. No lockout.
Sim.loadScenario("grace");
Sim.letGraceEnd();
Sim.driverCancel(Sim.servingRide("alex"));
assert(Sim.state.cancelStreak === 1, "first cancel");
assert(Sim.driver("alex").online, "still online after one");
assert(Sim.state.log.some(function (line) { return line.text.indexOf("1 more cancel") >= 0; }), "warning after the first cancel");
Sim.loadScenario("grace");
// loadScenario clears the streak. Do the two cancels without reloading between them.
Sim.letGraceEnd();
Sim.driverCancel(Sim.servingRide("alex"));
Sim.book("alex", {
  riderId: "riley",
  force: true,
  confirmed: true,
  allowSecond: true,
  pickup: Sim.driver("alex").pos,
  dropoff: { lat: Sim.driver("alex").pos.lat + 0.02, lng: Sim.driver("alex").pos.lng, name: "Short" },
});
// The second book may be blocked if the first cancel left him... he is still online.
var second = Sim.incomingRide("alex");
assert(second, "second ride offered");
Sim.letGraceEnd();
Sim.driverCancel(Sim.servingRide("alex"));
assert(Sim.state.cancelStreak >= 2, "two cancels");
assert(!Sim.driver("alex").online, "offline after the operator count");
Sim.goOnline();
assert(Sim.driver("alex").online, "no lockout: Go online works immediately");

// Driver no-show: do not move.
Sim.reset();
Sim.goOnline();
Sim.state.q.noShowIdleMin = 2;
Sim.driver("alex").pos = Fare.destination(Sim.state.trip.pickup, 1.2, 0);
var ns = Sim.book("alex", { force: true, skipGrace: true, confirmed: true });
assert(ns.ok, "no-show setup booked");
Sim.state.driveMode = "stop";
Sim.jump(130);
var ended = Sim.state.rides[0];
assert(ended.endReason === "driver-noshow", "sitting still is a driver no-show");
assert(ended.pay === 0, "rider pays nothing");
assert(!Sim.driver("alex").online, "no-show takes the driver offline");
assert(Sim.state.reviews.some(function (r) { return r.automatic && r.counts && r.reason.indexOf("didn't come") >= 0; }), "automatic 1-star counts");

// Arrived only at the point, then a no-show wait, then leaving pays nothing.
Sim.reset();
Sim.goOnline();
Sim.driver("alex").pos = Fare.destination(Sim.state.trip.pickup, 1.2, 0);
Sim.book("alex", { force: true, skipGrace: true, confirmed: true });
var early = Sim.arrive(Sim.servingRide("alex"));
assert(early.error, "Arrived is refused away from the pickup");
var active = Sim.servingRide("alex");
Sim.driver("alex").pos = { lat: active.pickup.lat, lng: active.pickup.lng, name: "At pickup" };
assert(Sim.arrive(active).ok, "Arrived works at the pin");
assert(Sim.riderNoShow(active).error, "cannot mark a no-show during the free wait");
Sim.leaveWait(active);
assert(active.endReason === "left-wait" && active.pay === 0, "leaving the wait charges nothing");

Sim.reset();
Sim.goOnline();
Sim.state.op.freeWaitMin = 5;
Sim.book("alex", { force: true, skipGrace: true, confirmed: true });
active = Sim.servingRide("alex");
Sim.driver("alex").pos = { lat: active.pickup.lat, lng: active.pickup.lng, name: "At pickup" };
Sim.arrive(active);
Sim.jump(5 * 60 + 2);
assert(Sim.riderNoShow(active).ok, "no-show after the wait");
assert(active.pay === active.quote.pickupCharge, "rider no-show pays the pickup empty drive only");
assert(active.pay < active.quote.total, "the trip fare is not charged");

// Mutual cancel before pickup and during the ride.
Sim.reset();
Sim.goOnline();
Sim.book("alex", { force: true, skipGrace: true, confirmed: true });
active = Sim.servingRide("alex");
Sim.proposeMutual(active, "jordan");
assert(active.status === "toPickup", "proposal alone does not cancel");
Sim.proposeMutual(active, "alex");
assert(active.endReason === "mutual" && active.pay === 0, "mutual before pickup pays nothing");
assert(!Sim.state.reviews.length, "mutual cancel leaves no review");

Sim.reset();
Sim.goOnline();
Sim.book("alex", { force: true, skipGrace: true, confirmed: true });
active = Sim.servingRide("alex");
Sim.driver("alex").pos = { lat: active.pickup.lat, lng: active.pickup.lng };
Sim.arrive(active);
Sim.startTrip(active);
Sim.state.driveMode = "dropoff";
Sim.advance(60);
active = Sim.servingRide("alex");
var miles = active.milesDriven;
Sim.proposeMutual(active, "alex");
Sim.proposeMutual(active, "jordan");
assert(active.endReason === "mutual", "mutual during the ride");
near(active.pay, Fare.mutualCharge(active.quote.perMile, active.quote.perMinute, miles, 1), 0.05, "pay is distance and time so far");
assert(active.pay < active.quote.total, "no return on a mutual cancel");

// Manual decline does not count. Automatic decline still counts. No response counts.
Sim.reset();
Sim.goOnline();
Sim.book("alex", { force: true, skipGrace: true, confirmed: true });
Sim.letGraceEnd && null;
Sim.driverCancel(Sim.servingRide("alex"));
var manual = Sim.rate(Sim.state.rides[0].id, "jordan", 2, "I was left waiting");
assert(manual.ok, "rider rated the cancel");
assert(manual.review.counts === false, "pending manual rating does not count yet");
var beforeStars = Sim.profile(Sim.driver("alex")).stars;
Sim.respond(manual.review.id, "decline");
assert(!manual.review.counts, "decline keeps it off the average");
assert(Math.abs(Sim.profile(Sim.driver("alex")).stars - beforeStars) < 1e-9, "stars did not move");
var auto = Sim.state.reviews.filter(function (r) { return r.automatic; })[0];
Sim.respond(auto.id, "decline");
assert(auto.counts && auto.stars === 1, "automatic review still counts after decline");
Sim.respond(auto.id, "glitch");
assert(auto.removed && !auto.counts, "a logged glitch removes it");

Sim.reset();
Sim.goOnline();
Sim.book("alex", { force: true, skipGrace: true, confirmed: true });
Sim.driverCancel(Sim.servingRide("alex"));
manual = Sim.rate(Sim.state.rides[0].id, "jordan", 4, "Late");
Sim.endResponseWindows();
assert(manual.review.counts && manual.review.stars === 4 && manual.review.status === "noresponse", "silence counts");

// Chain drops the return.
Sim.loadScenario("extra");
Sim.book("alex", { skipGrace: true, force: true, confirmed: true });
Sim.driver("alex").chaining = true;
Sim.driver("alex").chainRadius = 5;
var first = Sim.servingRide("alex");
var had = first.quote.returnCharge;
assert(had > 0, "first ride has a return");
// Put the ride in progress so a chain can attach.
first.status = "onTrip";
first.tripStartedAt = Sim.state.t;
var nextPickup = { lat: first.dropoff.lat, lng: first.dropoff.lng, name: "At the dropoff" };
var nextDrop = Fare.destination(first.dropoff, 1, 45);
nextDrop.name = "Next dropoff";
var chained = Sim.book("alex", {
  riderId: "riley",
  force: true,
  confirmed: true,
  allowSecond: true,
  skipGrace: true,
  pickup: nextPickup,
  dropoff: nextDrop,
});
assert(chained.ok, "chain booked: " + (chained.error || ""));
assert(first.quote.returnCharge === 0, "return came off");
assert(first.returnDropped === had, "records the removed return");
assert(first.quote.occupied > 0 && first.quote.total >= first.quote.occupied, "the occupied fare stays in the locked total");

// New-driver filter.
Sim.reset();
Sim.rider("jordan").acceptNewDrivers = false;
Sim.refreshList(true);
assert(!Sim.state.list.some(function (row) { return row.id === "sam"; }), "new driver hidden when the toggle is off");
Sim.rider("jordan").acceptNewDrivers = true;
Sim.rider("jordan").minStars = 4.8;
Sim.refreshList(true);
assert(!Sim.state.list.some(function (row) { return row.id === "luis"; }), "4.6 driver hidden by a 4.8 minimum");
assert(Sim.state.list.some(function (row) { return row.id === "sam"; }), "new driver still bypasses the star minimum");

// k stays inside the mockup's operator bounds via Fare.clamp. Partial pay uses the live k.
Sim.loadScenario("hold");
Sim.state.op.k = 3;
var kRide = Sim.servingRide("alex");
Sim.state.driveMode = "return";
guard = 0;
while (Sim.servingRide("alex") && Sim.holdView(Sim.servingRide("alex"), Sim.driver("alex")).pMile < 0.5 && guard < 400) {
  Sim.advance(5);
  guard += 1;
}
var kView = Sim.holdView(Sim.servingRide("alex"), Sim.driver("alex"));
near(kView.earnedMile, kRide.hold.milePart * Math.pow(kView.pMile, 3), 0.08, "live k=3 changes the payout, not the amount held");

// Price re-check asks before locking a changed fare.
Sim.rider("jordan").minStars = null;
Sim.rider("jordan").acceptNewDrivers = true;
Sim.loadScenario("extra");
Sim.refreshList(true);
var shown = Sim.state.list.filter(function (row) { return row.id === "alex"; })[0].quote.total;
Sim.driver("alex").perMile = 3;
var recheck = Sim.book("alex");
assert(recheck.needsConfirm, "tap shows the new price before confirm");
assert(Sim.state.prompt.total !== shown, "the new total is different");
var done = Sim.confirmBook();
assert(done.ok, "confirm books");
assert(done.ride.quote.perMile === 3, "locked the re-checked rate");

if (failed) {
  console.error(failed + " failed");
  process.exit(1);
}
console.log("sim.test.js ok");
