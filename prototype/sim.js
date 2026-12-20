// In-browser world. Sample people, a sim clock, and the ride rules.
// Distances are straight-line miles standing in for the routing engine.
(function (root, factory) {
  var Fare = typeof require === "function" ? require("./fare.js") : root.Fare;
  var Data = typeof require === "function" ? require("./data.js") : root.Data;
  var api = factory(Fare, Data);
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.Sim = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function (Fare, Data) {
  "use strict";

  var START_MIN = 16 * 60 + 30;
  var ARRIVE_MI = 0.08;
  var LEAVE_MI = 0.15;
  var SERVING = { toPickup: 1, waiting: 1, onTrip: 1, return: 1 };
  var INCOMING = { grace: 1, chainWait: 1 };
  var OPEN = { grace: 1, chainWait: 1, toPickup: 1, waiting: 1, onTrip: 1, return: 1 };

  var state;

  function clone(o) {
    return JSON.parse(JSON.stringify(o));
  }

  function log(text) {
    state.log.unshift({ t: state.t, text: text });
    if (state.log.length > 40) state.log.pop();
  }

  function clockLabel(t) {
    var mins = (START_MIN + (t == null ? state.t : t) / 60) % (24 * 60);
    var h = Math.floor(mins / 60);
    var m = Math.floor(mins % 60);
    var ap = h >= 12 ? "pm" : "am";
    var h12 = h % 12;
    if (h12 === 0) h12 = 12;
    return h12 + ":" + (m < 10 ? "0" : "") + m + " " + ap;
  }

  function fresh() {
    return {
      t: 0,
      speed: 10,
      paused: false,
      pauseReason: "",
      role: "rider",
      nextId: 1,
      log: [],
      prompt: null,
      q: {
        emptyPerMinute: true,
        separateEmptyRate: false,
        newUserReviews: 5,
        noShowIdleMin: 3,
        arrivalSlipMin: 10,
        farFromPinMi: 0.25,
        riderGrace: false,
        showDeclineRate: true,
        cushionPct: 20,
        tuningTripsNeeded: 50,
      },
      op: {
        region: "none",
        earningsFloor: null,
        checks: { license: true, insurance: false, background: false, vehicle: false },
        engine: "Valhalla",
        traffic: "none",
        autoReviewDriverCancel: true,
        autoReviewRiderCancel: true,
        cancelsBeforeOffline: 2,
        autoReviewDriverNoShow: true,
        freeWaitMin: 5,
        autoReviewRiderNoShow: true,
        responseWindowHours: 24,
        k: 2,
        graceSec: 45,
      },
      drivers: Data.drivers.map(clone),
      riders: Data.riders.map(clone),
      trip: {
        pickup: Data.pt("hillcrest"),
        dropoff: Data.pt("airport"),
      },
      rides: [],
      reviews: [],
      list: [],
      listAt: -999,
      riderOffset: 0,
      driveMode: "stop",
      chosen: "pin",
      paidTrips: 4,
      tuningLog: ["Not enough paid trips. The mockup keeps the defaults."],
      cancelStreak: 0,
      scenarioId: null,
    };
  }

  function reset() {
    var keep = state
      ? { speed: state.speed, role: state.role, q: state.q, op: state.op }
      : null;
    state = fresh();
    if (keep) {
      state.speed = keep.speed;
      state.role = keep.role;
      state.q = keep.q;
      state.op = keep.op;
    }
    refreshList(true);
    log("Mockup reset. Sample day starts at 4:30 pm.");
    return state;
  }

  state = fresh();

  function driver(id) {
    for (var i = 0; i < state.drivers.length; i++) if (state.drivers[i].id === id) return state.drivers[i];
    return null;
  }

  function rider(id) {
    for (var i = 0; i < state.riders.length; i++) if (state.riders[i].id === id) return state.riders[i];
    return null;
  }

  function alex() {
    return driver("alex");
  }

  function jordan() {
    return rider("jordan");
  }

  function reviewsAbout(id) {
    return state.reviews.filter(function (r) {
      return r.subjectId === id;
    });
  }

  function profile(person) {
    var extra = reviewsAbout(person.id).filter(function (r) {
      return !r.removed;
    });
    var counted = extra.filter(function (r) {
      return r.counts && r.stars != null;
    });
    var count = person.seedReviews + counted.length;
    var stars = null;
    if (count > 0) {
      var sum =
        person.seedSum +
        counted.reduce(function (s, r) {
          return s + r.stars;
        }, 0);
      stars = sum / count;
    }
    var manual = extra.filter(function (r) {
      return !r.automatic;
    });
    var declined = manual.filter(function (r) {
      return r.status === "declined" || r.status === "na";
    }).length;
    var summary = Fare.starSummary(extra);
    return {
      id: person.id,
      name: person.name,
      stars: stars,
      reviewCount: person.seedReviews + extra.length,
      counted: count,
      declined: declined,
      manualReceived: manual.length,
      isNew: Fare.isNew(person.seedReviews + extra.length, state.q.newUserReviews),
      avgFromSummary: summary.avg,
    };
  }

  function ratesOf(d) {
    if (d.pending && state.t >= d.pending.at) {
      d.perMile = d.pending.perMile;
      d.perMinute = d.pending.perMinute;
      d.minimumFare = d.pending.minimumFare;
      d.emptyPerMile = d.pending.emptyPerMile;
      d.pending = null;
      log(d.name + "'s new rates are live.");
    }
    return d;
  }

  function targetFor(d) {
    return Fare.targetOf({
      headingHome: d.headingHome && !!d.home,
      home: d.home,
      zone: d.zone,
    });
  }

  function startPoint(d) {
    var serving = servingRide(d.id);
    if (serving && serving.status === "onTrip") return serving.dropoff;
    if (serving && serving.status === "return") return d.pos;
    if (d.busy) return d.busy.dropoff;
    return d.pos;
  }

  function chainWaitMin(d) {
    var serving = servingRide(d.id);
    if (serving && serving.status === "onTrip") {
      var left = Fare.haversineMiles(d.pos, serving.dropoff);
      return Fare.cityMinutes(left);
    }
    if (d.busy) return Math.max(0, d.busy.remainingMin);
    return 0;
  }

  function buildQuote(d, pickup, dropoff) {
    ratesOf(d);
    var from = startPoint(d);
    var wait = chainWaitMin(d);
    var target = targetFor(d);
    var startDist = Fare.distanceToTarget(from, target);
    var dropDist = Fare.distanceToTarget(dropoff, target);
    var spec = Fare.quoteFromMiles({
      perMile: d.perMile,
      perMinute: d.perMinute,
      minimumFare: d.minimumFare,
      emptyPerMile: d.emptyPerMile,
      separateEmptyRate: state.q.separateEmptyRate,
      emptyPerMinute: state.q.emptyPerMinute,
      earningsFloor: state.op.earningsFloor,
      occupiedMiles: Fare.haversineMiles(pickup, dropoff),
      pickupMiles: Fare.haversineMiles(from, pickup),
      startDist: startDist,
      dropDist: dropDist,
    });
    spec.pickupMin += wait;
    spec.chainWaitMin = wait;
    spec.targetKind = target.kind;
    spec.targetLabel = target.label;
    spec.target = clone(target);
    spec.from = { lat: from.lat, lng: from.lng };
    return spec;
  }

  function minutesUntilClock(clockMin) {
    if (clockMin == null) return null;
    return clockMin - (START_MIN + state.t / 60);
  }

  function homeArrivalMin(d, dropoff, quote) {
    if (!d.home) return null;
    var toHome = Fare.cityMinutes(Fare.haversineMiles(dropoff, d.home));
    return quote.pickupMin + quote.occupiedMin + toHome;
  }

  function matchPair(riderP, driverP) {
    var rp = profile(riderP);
    var dp = profile(driverP);
    return Fare.canMatch(
      {
        reviewCount: rp.reviewCount,
        stars: rp.stars == null ? 0 : rp.stars,
        minStars: riderP.minStars,
        acceptNewDrivers: riderP.acceptNewDrivers,
      },
      {
        reviewCount: dp.reviewCount,
        stars: dp.stars == null ? 0 : dp.stars,
        minStars: driverP.minStars,
        acceptNewRiders: driverP.acceptNewRiders,
      },
      state.q.newUserReviews
    );
  }

  function servingRide(driverId) {
    for (var i = 0; i < state.rides.length; i++) {
      var r = state.rides[i];
      if (r.driverId === driverId && SERVING[r.status]) return r;
    }
    return null;
  }

  function incomingRide(driverId) {
    for (var i = 0; i < state.rides.length; i++) {
      var r = state.rides[i];
      if (r.driverId === driverId && INCOMING[r.status]) return r;
    }
    return null;
  }

  function riderRide(riderId) {
    for (var i = 0; i < state.rides.length; i++) {
      var r = state.rides[i];
      if (r.riderId === riderId && OPEN[r.status]) return r;
    }
    return null;
  }

  function withinChain(d, pickup) {
    var serving = servingRide(d.id);
    var focus = null;
    if (serving && serving.status === "onTrip") focus = serving.dropoff;
    else if (d.busy) focus = d.busy.dropoff;
    else return false;
    return Fare.haversineMiles(focus, pickup) <= d.chainRadius + 1e-6;
  }

  function phaseOk(d, pickup) {
    if (incomingRide(d.id)) return "Already has a ride waiting.";
    var serving = servingRide(d.id);
    if (!serving && !d.busy) return null;
    if (serving && serving.status === "return") return null;
    if (serving && serving.status === "onTrip") {
      if (!d.chaining) return "On a trip, and chaining is off.";
      if (!withinChain(d, pickup)) return "Pickup is outside the chaining radius of the dropoff.";
      return null;
    }
    if (!serving && d.busy) {
      if (!d.chaining) return "Finishing another ride, and chaining is off.";
      if (!withinChain(d, pickup)) return "Pickup is outside the chaining radius of the dropoff.";
      return null;
    }
    return "Already on the way to someone.";
  }

  function explainOffer(d, who, pickup, dropoff) {
    if (!d.online) return "Offline.";
    if (d.hidden) return "Hidden while editing rates (hybrid).";
    var quote = buildQuote(d, pickup, dropoff);
    var phase = phaseOk(d, pickup);
    if (phase) return phase;
    if (!matchPair(who, d)) return "Filtered by stars or the new-user switch.";
    if (d.clockOff != null && d.home) {
      var arrive = homeArrivalMin(d, dropoff, quote);
      var left = minutesUntilClock(d.clockOff);
      if (Fare.clockOffBlocks(arrive, left)) {
        return (
          "Clock-off. Home would be " +
          arrive.toFixed(0) +
          " min from now, after clock-off (" +
          left.toFixed(0) +
          " min left)."
        );
      }
    }
    return null;
  }

  function listDrivers(forRider) {
    var out = [];
    for (var i = 0; i < state.drivers.length; i++) {
      var d = state.drivers[i];
      var why = explainOffer(d, forRider, state.trip.pickup, state.trip.dropoff);
      if (why) continue;
      var quote = buildQuote(d, state.trip.pickup, state.trip.dropoff);
      if (forRider.sort === "cheapest" || forRider.sort === "best") {
        if (quote.pickupMin > forRider.maxWaitMin + 1e-6) continue;
      }
      out.push({ id: d.id, quote: quote });
    }
    out.sort(function (a, b) {
      if (forRider.sort === "wait") return a.quote.pickupMin - b.quote.pickupMin;
      if (forRider.sort === "dropoff") {
        return (
          a.quote.pickupMin + a.quote.occupiedMin - (b.quote.pickupMin + b.quote.occupiedMin)
        );
      }
      return a.quote.total - b.quote.total;
    });
    return out;
  }

  function refreshList(force) {
    if (!force && state.t - state.listAt < 30) return state.list;
    state.list = listDrivers(jordan());
    state.listAt = state.t;
    return state.list;
  }

  function bestMatch(rows) {
    if (!rows.length) return null;
    var fares = rows.map(function (r) {
      return r.quote.total;
    });
    var waits = rows.map(function (r) {
      return r.quote.pickupMin;
    });
    var f0 = Math.min.apply(null, fares);
    var f1 = Math.max.apply(null, fares);
    var w0 = Math.min.apply(null, waits);
    var w1 = Math.max.apply(null, waits);
    var best = null;
    var bestScore = 1e9;
    for (var i = 0; i < rows.length; i++) {
      var fn = f1 === f0 ? 0 : (rows[i].quote.total - f0) / (f1 - f0);
      var wn = w1 === w0 ? 0 : (rows[i].quote.pickupMin - w0) / (w1 - w0);
      var score = 0.6 * fn + 0.4 * wn;
      if (score < bestScore) {
        bestScore = score;
        best = rows[i];
      }
    }
    return best;
  }

  function riderLive(pickup) {
    if (!state.riderOffset) return { lat: pickup.lat, lng: pickup.lng };
    return Fare.destination(pickup, state.riderOffset, 90);
  }

  function makeRide(d, who, pickup, dropoff, quote, opts) {
    opts = opts || {};
    var serving = servingRide(d.id);
    var chained = false;
    if (serving && serving.status === "return") {
      settleReturn(serving, "booked", d.pos);
      serving = null;
    } else if (serving && serving.status === "onTrip") {
      if (serving.quote.returnCharge > 0) {
        var removed = serving.quote.returnCharge;
        serving.quote = Fare.chainRemoveReturn(serving.quote);
        serving.returnDropped = removed;
        log(
          "Chain: " +
            rider(serving.riderId).name +
            "'s return of " +
            Fare.money(removed) +
            " came off. The rest of that quote stays."
        );
      } else {
        log("Chain: the current ride had no return charge to remove.");
      }
      chained = true;
    } else if (d.busy) {
      log(
        "Chain: the rider " +
          d.name +
          " is dropping off does not pay a return" +
          (d.busy.returnCharge ? " (sample hold was " + Fare.money(d.busy.returnCharge) + ")" : "") +
          "."
      );
      d.busy.returnDropped = true;
      chained = true;
    }
    var after = chained || d.busy ? "chainWait" : "toPickup";
    var status = d.human && !opts.skipGrace ? "grace" : after;
    var ride = {
      id: state.nextId++,
      driverId: d.id,
      riderId: who.id,
      status: status,
      afterGrace: after,
      bookedAt: state.t,
      graceEndsAt: state.t + state.op.graceSec,
      quote: quote,
      pickup: { lat: pickup.lat, lng: pickup.lng, name: pickup.name },
      dropoff: { lat: dropoff.lat, lng: dropoff.lng, name: dropoff.name },
      chosen: state.chosen || "pin",
      riderLive: riderLive(pickup),
      quotedPickupAt: state.t + quote.pickupMin * 60,
      startGap: Fare.haversineMiles(d.pos, pickup),
      startedToward: false,
      arrivedAt: null,
      leftPickup: false,
      tripStartedAt: null,
      milesDriven: 0,
      hold: null,
      mutualFrom: null,
      returnDropped: 0,
      endReason: "",
      pay: 0,
      canRate: [],
      rated: {},
    };
    state.rides.unshift(ride);
    if (status === "grace") {
      state.paused = true;
      state.pauseReason =
        "Grace window for " +
        d.name +
        ". Decline has no penalty. The clock is paused so a fast sim cannot skip the tap.";
      log(who.name + " booked " + d.name + ". Grace window is " + state.op.graceSec + " seconds. No penalty for a decline.");
    } else {
      log(who.name + " booked " + d.name + ".");
    }
    return ride;
  }

  function book(driverId, opts) {
    opts = opts || {};
    var d = driver(driverId);
    var who = rider(opts.riderId || "jordan");
    var pickup = opts.pickup || state.trip.pickup;
    var dropoff = opts.dropoff || state.trip.dropoff;
    if (who.id === "jordan" && riderRide("jordan") && !opts.allowSecond) {
      return { error: "You already have a ride." };
    }
    var why = explainOffer(d, who, pickup, dropoff);
    if (why && !opts.force) return { error: why };
    var quote = buildQuote(d, pickup, dropoff);
    if (!opts.confirmed && !opts.force && who.id === "jordan") {
      var snap = null;
      for (var i = 0; i < state.list.length; i++) if (state.list[i].id === d.id) snap = state.list[i];
      if (snap && Fare.cents(snap.quote.total) !== Fare.cents(quote.total)) {
        state.prompt = {
          kind: "price",
          driverId: d.id,
          total: quote.total,
          was: snap.quote.total,
          quote: quote,
        };
        return { needsConfirm: true, quote: quote };
      }
    }
    state.prompt = null;
    var ride = makeRide(d, who, pickup, dropoff, quote, opts);
    refreshList(true);
    return { ok: true, ride: ride, quote: quote };
  }

  function confirmBook() {
    if (!state.prompt || state.prompt.kind !== "price") return { error: "Nothing to confirm." };
    var id = state.prompt.driverId;
    state.prompt = null;
    return book(id, { confirmed: true });
  }

  function findRide(id) {
    for (var i = 0; i < state.rides.length; i++) if (state.rides[i].id === id) return state.rides[i];
    return null;
  }

  function endRide(ride, reason, pay) {
    ride.status = reason === "done" ? "done" : "ended";
    ride.endReason = reason;
    ride.pay = pay || 0;
    ride.mutualFrom = null;
    if (reason === "done") {
      state.paidTrips += 1;
      if (ride.driverId === "alex") state.cancelStreak = 0;
      ride.canRate = [ride.riderId, ride.driverId];
      log("Ride done. " + Fare.money(ride.pay) + " is the settled total, return included only for what was earned.");
    }
  }

  function addAuto(ride, subjectId, reason, on) {
    if (!on) {
      log("Automatic review is off, so none was added. (" + reason + ")");
      return;
    }
    state.reviews.unshift({
      id: state.nextId++,
      rideId: ride.id,
      subjectId: subjectId,
      authorId: "auto",
      automatic: true,
      kind: "auto",
      starsWritten: 1,
      stars: 1,
      counts: true,
      removed: false,
      status: "open",
      reason: reason,
      createdAt: state.t,
      deadline: state.t + state.op.responseWindowHours * 3600,
    });
    log("Automatic 1-star for " + (driver(subjectId) || rider(subjectId)).name + ": " + reason);
  }

  function openManual(ride, authorId, subjectId) {
    ride.canRate = [authorId];
    ride.rateSubject = subjectId;
  }

  function releaseHold(ride) {
    if (ride.hold && !ride.hold.frozen) {
      ride.hold.frozen = holdView(ride, driver(ride.driverId));
    }
  }

  function driverCancel(ride) {
    if (ride.status === "grace") {
      ride.status = "ended";
      ride.endReason = "grace";
      ride.pay = 0;
      state.paused = false;
      state.pauseReason = "";
      log("Declined inside the grace window. No charge. No stars. The cancel streak stays " + state.cancelStreak + ".");
      refreshList(true);
      return;
    }
    releaseHold(ride);
    ride.status = "ended";
    ride.endReason = "driver-cancel";
    ride.pay = 0;
    addAuto(ride, ride.driverId, "driver cancelled after grace window", state.op.autoReviewDriverCancel);
    openManual(ride, ride.riderId, ride.driverId);
    if (ride.driverId === "alex") {
      state.cancelStreak += 1;
      var limit = state.op.cancelsBeforeOffline;
      if (state.cancelStreak >= limit) {
        alex().online = false;
        alex().offlineAt = null;
        log("That was cancel " + state.cancelStreak + ". You are offline. There is no lockout. Tap Go online when you want.");
      } else if (state.cancelStreak === limit - 1) {
        log("1 more cancel and you'll be put offline.");
      }
    }
    refreshList(true);
  }

  function riderCancel(ride) {
    var inCar = ride.status === "onTrip" || ride.status === "return";
    var inRiderGrace = state.q.riderGrace && state.t - ride.bookedAt <= state.op.graceSec;
    releaseHold(ride);
    ride.status = "ended";
    ride.endReason = inCar ? "rider-cancel-incar" : "rider-cancel";
    ride.pay = inCar ? ride.quote.total : 0;
    if (inRiderGrace && !inCar) {
      log("Rider cancelled inside a grace window this mockup can turn on. The default is no rider cancel window, and there is no automatic review in this case.");
    } else {
      addAuto(ride, ride.riderId, "rider cancelled", state.op.autoReviewRiderCancel);
      openManual(ride, ride.driverId, ride.riderId);
    }
    if (inCar) log("Rider cancelled in the car. The locked fare " + Fare.money(ride.pay) + " is charged.");
    else log("Rider cancelled before the ride started. The fare is not charged. A driver who already drove toward them is a case the docs still defer.");
    refreshList(true);
  }

  function driverNoShow(ride) {
    ride.status = "ended";
    ride.endReason = "driver-noshow";
    ride.pay = 0;
    addAuto(ride, ride.driverId, "didn't come to pickup", state.op.autoReviewDriverNoShow);
    openManual(ride, ride.riderId, ride.driverId);
    var d = driver(ride.driverId);
    d.online = false;
    d.offlineAt = null;
    log(d.name + " didn't come to the pickup. The rider pays nothing. " + d.name + " is offline. There is no lockout.");
    state.paused = false;
    refreshList(true);
  }

  function riderNoShow(ride) {
    if (ride.leftPickup) {
      log("You left the pickup, so you cannot mark a no-show. The rider pays nothing.");
      return { error: "Left the pickup." };
    }
    var wait = state.op.freeWaitMin * 60;
    if (state.t + 1e-6 < ride.arrivedAt + wait) return { error: "The free wait is not over." };
    ride.status = "ended";
    ride.endReason = "rider-noshow";
    ride.pay = ride.quote.pickupCharge;
    addAuto(ride, ride.riderId, "wasn't at pickup", state.op.autoReviewRiderNoShow);
    openManual(ride, ride.driverId, ride.riderId);
    log(
      "Rider no-show. Charge is the empty drive to the pickup only: " +
        Fare.money(ride.pay) +
        ". No wait fee. The trip fare is not charged."
    );
    refreshList(true);
    return { ok: true };
  }

  function leaveWait(ride) {
    ride.leftPickup = true;
    ride.status = "ended";
    ride.endReason = "left-wait";
    ride.pay = 0;
    log("Driver left the pickup during the wait. No no-show. The rider pays nothing. The docs add no review for this.");
    refreshList(true);
  }

  function acceptMutual(ride) {
    var inCar = ride.status === "onTrip" || ride.status === "return";
    var d = driver(ride.driverId);
    var minutes = ride.tripStartedAt == null ? 0 : (state.t - ride.tripStartedAt) / 60;
    var pay = inCar ? Fare.mutualCharge(ride.quote.perMile, ride.quote.perMinute, ride.milesDriven, minutes) : 0;
    if (ride.hold) ride.hold.forfeited = false;
    ride.status = "ended";
    ride.endReason = "mutual";
    ride.pay = pay;
    ride.canRate = [];
    ride.mutualFrom = null;
    log(
      inCar
        ? "Canceled together during the ride. Pay is " +
            Fare.money(pay) +
            " for " +
            Fare.milesText(ride.milesDriven) +
            " miles and " +
            minutes.toFixed(1) +
            " minutes. No return. No reviews."
        : "Canceled together before pickup. Nobody pays. No reviews."
    );
    refreshList(true);
    d.offlineAt = d.offlineAt;
  }

  function chosenPoint(ride) {
    return ride.chosen === "live" ? ride.riderLive : ride.pickup;
  }

  function holdView(ride, d) {
    if (!ride.hold) return null;
    var distNow = Fare.distanceToTarget(d.pos, ride.hold.target);
    var left = Fare.distanceLeft(distNow, ride.hold.startDist);
    var timeLeft = left > 1e-6 ? Fare.returnMinutes(left, distNow) : 0;
    return Fare.evaluateHold({
      extra: ride.hold.extra,
      milePart: ride.hold.milePart,
      timePart: ride.hold.timePart,
      k: state.op.k,
      cushionPct: ride.hold.cushionPct,
      startTimeMin: ride.hold.startTimeMin,
      elapsedMin: (state.t - ride.hold.startedAt) / 60,
      distanceLeftNow: left,
      timeLeftNow: timeLeft,
      bestLeft: ride.hold.bestLeft,
      bestTimeLeft: ride.hold.bestTimeLeft,
      forfeited: !!ride.hold.forfeited,
    });
  }

  function rememberClosest(ride, view, d) {
    if (view.bestLeft < ride.hold.bestLeft - 1e-9) {
      ride.hold.bestPoint = { lat: d.pos.lat, lng: d.pos.lng };
    }
    ride.hold.bestLeft = view.bestLeft;
    ride.hold.bestTimeLeft = view.bestTimeLeft;
    ride.hold.live = view;
  }

  function settleReturn(ride, how, point) {
    var d = driver(ride.driverId);
    if (!ride.hold) {
      endRide(ride, "done", roundPay(ride));
      return;
    }
    var view;
    if (how === "booked") {
      var distNow = Fare.distanceToTarget(point, ride.hold.target);
      view = Fare.payoffAtPoint({
        extra: ride.hold.extra,
        startDist: ride.hold.startDist,
        distToTarget: distNow,
        milePart: ride.hold.milePart,
        timePart: ride.hold.timePart,
        k: state.op.k,
        cushionPct: ride.hold.cushionPct,
        startTimeMin: ride.hold.startTimeMin,
        elapsedMin: (state.t - ride.hold.startedAt) / 60,
      });
      view.status = "booked";
      log(
        "Booked during the return. The booking point is the closest point for this payoff. Earned " +
          Fare.money(view.earned) +
          ", released " +
          Fare.money(view.released) +
          "."
      );
    } else if (how === "forfeit") {
      ride.hold.forfeited = true;
      view = holdView(ride, d);
      log("Going offline forfeits the return. " + Fare.money(ride.hold.milePart + ride.hold.timePart) + " goes back to the rider. A lost signal would not do this.");
    } else {
      view = holdView(ride, d);
    }
    ride.hold.frozen = view;
    ride.hold.live = view;
    var base = ride.quote.total - ride.quote.returnCharge;
    var pay = Fare.roundMoney(base + (view.earned || 0));
    endRide(ride, "done", pay);
  }

  function roundPay(ride) {
    return ride.quote.total;
  }

  function beginReturnOrFinish(ride) {
    var q = ride.quote;
    if (q.extra > 1e-6 && q.returnCharge > 0) {
      ride.status = "return";
      ride.hold = {
        extra: q.extra,
        milePart: q.milePart,
        timePart: q.timePart,
        startDist: q.startDist,
        target: q.target,
        startTimeMin: q.returnMin,
        cushionPct: state.q.cushionPct,
        startedAt: state.t,
        bestLeft: q.extra,
        bestTimeLeft: q.returnMin,
        bestPoint: { lat: ride.dropoff.lat, lng: ride.dropoff.lng },
        forfeited: false,
        frozen: null,
        live: null,
      };
      log(
        "Return hold started. Extra " +
          Fare.milesText(q.extra) +
          " mi. Held " +
          Fare.money(q.returnCharge) +
          ". Deadline is the predicted extra drive plus the cushion. k is the operator's current k."
      );
      if (ride.driverId === "alex") state.driveMode = "stop";
    } else {
      log("No return charge. The dropoff is closer than the start, or the same distance.");
      endRide(ride, "done", q.total);
    }
  }

  function stepDriver(d, goal, miles) {
    var next = Fare.moveToward(d.pos, goal, miles);
    var moved = Fare.haversineMiles(d.pos, next);
    d.pos = { lat: next.lat, lng: next.lng, name: d.pos.name };
    return moved;
  }

  function tickRide(ride, dt) {
    var d = driver(ride.driverId);
    if (ride.status === "grace") {
      if (!state.paused && state.t >= ride.graceEndsAt) finishGrace(ride);
      return;
    }
    if (ride.status === "chainWait") {
      var still = servingRide(d.id);
      var busyLeft = d.busy && d.busy.remainingMin > 0;
      if (!still && !busyLeft) {
        ride.status = "toPickup";
        ride.startGap = Fare.haversineMiles(d.pos, chosenPoint(ride));
        log(d.name + " finished the previous ride and is heading to the next pickup.");
      }
      return;
    }
    var miles = 0;
    if (ride.status === "toPickup") {
      var goal = chosenPoint(ride);
      var gap = Fare.haversineMiles(d.pos, goal);
      if (gap <= ARRIVE_MI || gap + 0.05 < ride.startGap) ride.startedToward = true;
      var eta = Fare.cityMinutes(gap);
      var slip = state.q.arrivalSlipMin;
      var idle = state.q.noShowIdleMin;
      if (!ride.startedToward && state.t > ride.bookedAt + idle * 60) {
        driverNoShow(ride);
        return;
      }
      if (ride.startedToward && state.t + eta * 60 > ride.quotedPickupAt + slip * 60) {
        driverNoShow(ride);
        return;
      }
      if (d.human) {
        if (state.driveMode === "pickup") miles = (Fare.CITY_MPH * dt) / 3600;
        else if (state.driveMode === "away") miles = (Fare.CITY_MPH * dt) / 3600;
      } else miles = (Fare.CITY_MPH * dt) / 3600;
      if (miles > 0) {
        if (!d.human || state.driveMode === "pickup") stepDriver(d, goal, miles);
        else {
          var away = Fare.destination(d.pos, miles, Fare.bearing(goal, d.pos));
          d.pos = { lat: away.lat, lng: away.lng, name: d.pos.name };
        }
      }
      if (!d.human && Fare.haversineMiles(d.pos, goal) <= ARRIVE_MI) arrive(ride);
      return;
    }
    if (ride.status === "waiting") {
      if (d.human && state.driveMode === "away") {
        var outWait = Fare.destination(d.pos, (Fare.CITY_MPH * dt) / 3600, 90);
        d.pos = { lat: outWait.lat, lng: outWait.lng, name: d.pos.name };
      }
      var here = Fare.haversineMiles(d.pos, chosenPoint(ride));
      if (here > LEAVE_MI) {
        leaveWait(ride);
        return;
      }
      if (!d.human && state.t >= ride.arrivedAt + 20 && ride.riderId === "jordan") {
        // The founder decides whether to get in. NPCs do not auto-start Jordan's ride.
      } else if (!d.human && ride.riderId !== "jordan" && state.t >= ride.arrivedAt + 15) {
        startTrip(ride);
      }
      return;
    }
    if (ride.status === "onTrip") {
      var speed = Fare.CITY_MPH;
      var step = (speed * dt) / 3600;
      var before = Fare.haversineMiles(d.pos, ride.dropoff);
      if (d.human) {
        if (state.driveMode === "dropoff") ride.milesDriven += stepDriver(d, ride.dropoff, step);
        else if (state.driveMode === "away") {
          var back = Fare.destination(d.pos, step, Fare.bearing(ride.dropoff, d.pos));
          ride.milesDriven += step;
          d.pos = { lat: back.lat, lng: back.lng, name: d.pos.name };
        }
      } else {
        ride.milesDriven += stepDriver(d, ride.dropoff, step);
      }
      if (Fare.haversineMiles(d.pos, ride.dropoff) <= 0.05 || before <= step) {
        d.pos = { lat: ride.dropoff.lat, lng: ride.dropoff.lng, name: ride.dropoff.name };
        beginReturnOrFinish(ride);
      }
      return;
    }
    if (ride.status === "return") {
      var viewPre = holdView(ride, d);
      var aim = Fare.returnAim(d.pos, ride.hold.target, ride.hold.startDist);
      var mph = Fare.returnSpeedMph(Fare.distanceToTarget(d.pos, ride.hold.target));
      var stepR = (mph * dt) / 3600;
      if (d.human) {
        if (state.driveMode === "return") stepDriver(d, aim, stepR);
        else if (state.driveMode === "away") {
          var out = Fare.destination(d.pos, stepR, Fare.bearing(aim, d.pos));
          d.pos = { lat: out.lat, lng: out.lng, name: d.pos.name };
        }
      } else {
        stepDriver(d, aim, stepR);
      }
      var view = holdView(ride, d);
      rememberClosest(ride, view, d);
      if (view.status === "earned" || view.status === "partial") {
        settleReturn(ride, "time", d.pos);
      }
      viewPre = view;
    }
  }

  function tickBusy(d, dt) {
    if (!d.busy) return;
    d.busy.remainingMin = Math.max(0, d.busy.remainingMin - dt / 60);
    var step = (Fare.CITY_MPH * dt) / 3600;
    stepDriver(d, d.busy.dropoff, step);
    if (d.busy.remainingMin <= 0 || Fare.haversineMiles(d.pos, d.busy.dropoff) < 0.05) {
      d.pos = { lat: d.busy.dropoff.lat, lng: d.busy.dropoff.lng, name: d.busy.dropoff.name };
      d.busy = null;
    }
  }

  function advance(dt) {
    if (!(dt > 0)) return;
    var slices = Math.max(1, Math.ceil(dt));
    var step = dt / slices;
    for (var s = 0; s < slices; s++) advanceSlice(step);
  }

  function advanceSlice(dt) {
    state.t += dt;
    for (var i = 0; i < state.drivers.length; i++) {
      var d = state.drivers[i];
      ratesOf(d);
      if (d.offlineAt != null && state.t >= d.offlineAt) {
        d.online = false;
        d.offlineAt = null;
        log(d.name + " is offline. The 30-second delay ended.");
        refreshList(true);
      }
      if (!d.human) tickBusy(d, dt);
    }
    // Copy the list: ticks can unshift/end rides.
    var snapshot = state.rides.slice();
    for (var r = 0; r < snapshot.length; r++) {
      if (OPEN[snapshot[r].status]) tickRide(snapshot[r], dt);
    }
    for (var v = 0; v < state.reviews.length; v++) {
      var rev = state.reviews[v];
      if (!rev.removed && rev.status === "pending" && state.t >= rev.deadline) {
        var applied = Fare.applyResponse(rev, "noresponse");
        copyReview(rev, applied);
        log("Review response window ended. Silence counts as no response, so a review a person wrote now counts.");
      }
      if (!rev.removed && rev.automatic && rev.status === "open" && state.t >= rev.deadline) {
        rev.status = "noresponse";
      }
    }
    if (state.t - state.listAt >= 30) refreshList(true);
  }

  function copyReview(target, src) {
    target.status = src.status;
    target.counts = src.counts;
    target.stars = src.stars;
    target.removed = src.removed;
  }

  function jump(seconds) {
    var left = seconds;
    var was = state.paused;
    state.paused = false;
    while (left > 1e-6) {
      var step = Math.min(left, 20);
      advance(step);
      left -= step;
    }
    state.paused = was;
  }

  function endResponseWindows() {
    var horizon = state.t;
    for (var i = 0; i < state.reviews.length; i++) {
      if (state.reviews[i].deadline > horizon) horizon = state.reviews[i].deadline;
    }
    state.t = horizon + 1;
    for (var v = 0; v < state.reviews.length; v++) {
      var rev = state.reviews[v];
      if (!rev.removed && rev.status === "pending") {
        copyReview(rev, Fare.applyResponse(rev, "noresponse"));
      }
      if (!rev.removed && rev.automatic && (rev.status === "open" || rev.status === "pending")) {
        rev.status = "noresponse";
      }
    }
    log("Sim tool: the review response window is treated as ended. Silence is No response.");
  }

  function arrive(ride) {
    var d = driver(ride.driverId);
    var goal = chosenPoint(ride);
    if (Fare.haversineMiles(d.pos, goal) > ARRIVE_MI) {
      return { error: "GPS is not at the point you chose." };
    }
    ride.status = "waiting";
    ride.arrivedAt = state.t;
    ride.leftPickup = false;
    log("Arrived at the " + (ride.chosen === "live" ? "rider's live location" : "pickup pin") + ". Free wait is " + state.op.freeWaitMin + " minutes. Stay at the pickup.");
    return { ok: true };
  }

  function finishGrace(ride) {
    ride.status = ride.afterGrace;
    var d = driver(ride.driverId);
    ride.startGap = Fare.haversineMiles(d.pos, chosenPoint(ride));
    ride.startedToward = false;
    state.paused = false;
    state.pauseReason = "";
    log("Grace window ended. The ride stands.");
  }

  function startTrip(ride) {
    if (ride.status !== "waiting") {
      return { error: "The driver has not tapped Arrived." };
    }
    ride.status = "onTrip";
    ride.tripStartedAt = state.t;
    ride.milesDriven = 0;
    log("Ride started. Live location stops now. It is not shared during the trip.");
    return { ok: true };
  }

  function skipToDropoff() {
    var ride = servingRide("alex") || incomingRide("alex");
    if (!ride || ride.driverId !== "alex") return { error: "Alex has no ride to skip." };
    state.paused = false;
    state.pauseReason = "";
    if (ride.status === "grace") ride.status = ride.afterGrace;
    if (ride.status === "chainWait") ride.status = "toPickup";
    var d = alex();
    d.pos = { lat: ride.pickup.lat, lng: ride.pickup.lng, name: ride.pickup.name };
    ride.status = "onTrip";
    ride.tripStartedAt = state.t;
    ride.milesDriven = ride.quote.occupiedMiles;
    d.pos = { lat: ride.dropoff.lat, lng: ride.dropoff.lng, name: ride.dropoff.name };
    beginReturnOrFinish(ride);
    log("Sim tool: skipped to the dropoff.");
    return { ok: true, ride: ride };
  }

  function letGraceEnd() {
    var ride = incomingRide("alex");
    if (!ride || ride.status !== "grace") return { error: "No grace window is open." };
    state.t = Math.max(state.t, ride.graceEndsAt);
    finishGrace(ride);
    return { ok: true };
  }

  function proposeMutual(ride, who) {
    if (!OPEN[ride.status]) return { error: "This ride is already over." };
    if (ride.mutualFrom && ride.mutualFrom !== who) {
      acceptMutual(ride);
      return { ok: true, accepted: true };
    }
    ride.mutualFrom = who;
    log(who + " proposed canceling together. The ride stays as it is until the other person accepts.");
    return { ok: true, accepted: false };
  }

  function saveRates(draft) {
    var d = alex();
    d.pending = {
      perMile: Number(draft.perMile),
      perMinute: Number(draft.perMinute),
      minimumFare: draft.minimumFare == null || draft.minimumFare === "" ? null : Number(draft.minimumFare),
      emptyPerMile: Number(draft.emptyPerMile == null ? draft.perMile : draft.emptyPerMile),
      at: state.t + 30,
    };
    log("Rates saved. They show up for new quotes in 30 seconds. A booked ride keeps its price.");
    return d.pending;
  }

  function requestOffline() {
    var d = alex();
    var ride = servingRide("alex");
    if (ride && ride.status === "return" && ride.hold && !ride.hold.frozen) {
      var view = holdView(ride, d);
      state.prompt = {
        kind: "forfeit",
        rideId: ride.id,
        amount: view.held,
        text:
          "Going offline now forfeits the return still pending (" +
          Fare.money(view.held) +
          "). A lost signal does not forfeit it.",
      };
      return { needsConfirm: true };
    }
    d.offlineAt = state.t + 30;
    log("Offline in 30 seconds. Until then you can still be booked.");
    return { ok: true };
  }

  function confirmForfeit() {
    if (!state.prompt || state.prompt.kind !== "forfeit") return { error: "Nothing to confirm." };
    var ride = findRide(state.prompt.rideId);
    state.prompt = null;
    if (ride && ride.status === "return") settleReturn(ride, "forfeit", alex().pos);
    alex().offlineAt = state.t + 30;
    log("Offline in 30 seconds.");
    return { ok: true };
  }

  function goOnline() {
    var d = alex();
    d.online = true;
    d.offlineAt = null;
    var checks = state.op.checks;
    var names = [];
    if (checks.license) names.push("license");
    if (checks.insurance) names.push("insurance");
    if (checks.background) names.push("background");
    if (checks.vehicle) names.push("vehicle");
    if (names.length) log("Sample checks passed (" + names.join(", ") + "). This mockup does not run a real check.");
    log("You are online. Rides auto-accept.");
    refreshList(true);
    return { ok: true };
  }

  function setHybrid(on) {
    alex().hidden = !!on;
    log(on ? "Hybrid edit is on. New riders do not see you. The current ride continues." : "Hybrid edit is off. You show up on the next list refresh.");
    refreshList(true);
  }

  function rate(rideId, authorId, stars, reason) {
    var ride = findRide(rideId);
    if (!ride) return { error: "No ride." };
    if (ride.rated[authorId]) return { error: "Already rated." };
    if (ride.canRate.indexOf(authorId) === -1) return { error: "This ride does not take a rating from that person." };
    var subject = ride.rateSubject;
    if (ride.endReason === "done") {
      subject = authorId === ride.riderId ? ride.driverId : ride.riderId;
    }
    var manual = ride.endReason !== "done";
    var review = {
      id: state.nextId++,
      rideId: ride.id,
      subjectId: subject,
      authorId: authorId,
      automatic: false,
      kind: manual ? "manual" : "trip",
      starsWritten: Number(stars),
      stars: manual ? null : Number(stars),
      counts: !manual,
      removed: false,
      status: manual ? "pending" : "confirmed",
      reason: reason || "",
      createdAt: state.t,
      deadline: state.t + state.op.responseWindowHours * 3600,
    };
    state.reviews.unshift(review);
    ride.rated[authorId] = true;
    log(
      manual
        ? "Rating saved. It counts toward stars only if the other person confirms, or the window ends with no response."
        : "Trip review saved. It counts toward stars."
    );
    return { ok: true, review: review };
  }

  function respond(reviewId, response) {
    var rev = null;
    for (var i = 0; i < state.reviews.length; i++) if (state.reviews[i].id === reviewId) rev = state.reviews[i];
    if (!rev) return { error: "No review." };
    if (rev.kind === "trip") return { error: "A completed-trip review does not use Confirm / Decline / N/A." };
    var applied = Fare.applyResponse(rev, response);
    if (applied === rev && response === "glitch") return { error: "A glitch log only removes an automatic review." };
    copyReview(rev, applied);
    if (response === "glitch") {
      log("App log shows a glitch. The automatic review is removed and does not count.");
    } else if (rev.automatic) {
      log("Response recorded (" + rev.status + "). The automatic 1-star still counts.");
    } else if (rev.counts) {
      log("Response recorded (" + rev.status + "). The stars count.");
    } else {
      log("Response recorded (" + rev.status + "). The stars do not count. Both sides stay visible.");
    }
    return { ok: true, review: rev };
  }

  function placeNorth(center, miles) {
    var p = Fare.destination(center, miles, 0);
    p.name = miles.toFixed(1) + " mi north of the zone center";
    return p;
  }

  function clearMotion() {
    var sort = jordan().sort;
    var maxWaitMin = jordan().maxWaitMin;
    state.rides = [];
    state.reviews = [];
    state.paused = false;
    state.pauseReason = "";
    state.prompt = null;
    state.driveMode = "stop";
    state.cancelStreak = 0;
    state.riderOffset = 0;
    state.drivers = Data.drivers.map(clone);
    state.riders = Data.riders.map(clone);
    jordan().sort = sort;
    jordan().maxWaitMin = maxWaitMin;
    jordan().minStars = null;
    jordan().acceptNewDrivers = true;
  }

  function baseAlex(rates) {
    var d = alex();
    d.online = true;
    d.hidden = false;
    d.offlineAt = null;
    d.pending = null;
    d.headingHome = false;
    d.clockOff = null;
    d.chaining = false;
    d.perMile = rates.perMile;
    d.perMinute = rates.perMinute;
    d.minimumFare = rates.minimumFare;
    d.emptyPerMile = rates.perMile;
    d.zone = { name: "Sample zone", center: { lat: 32.7446, lng: -117.1295, name: "North Park" }, radius: 2 };
    d.home = { lat: 32.7446, lng: -117.1295, name: "Sample home" };
  }

  function loadScenario(id) {
    clearMotion();
    state.scenarioId = id;
    var center = { lat: 32.7446, lng: -117.1295, name: "North Park" };
    var d = alex();
    if (id === "extra" || id === "hold") {
      baseAlex({ perMile: 1, perMinute: 0.2, minimumFare: null });
      d.zone.center = center;
      d.zone.radius = 2;
      d.pos = placeNorth(center, 10);
      d.pos.name = "8 miles outside the zone";
      state.trip.pickup = placeNorth(center, 10.2);
      state.trip.pickup.name = "Pickup, just past Alex";
      state.trip.dropoff = placeNorth(center, 12);
      state.trip.dropoff.name = "Dropoff, 10 miles outside";
      d.home = placeNorth(center, 9);
      d.home.name = "Home (not the target while heading home is off)";
      log("Scenario: driver starts 8 miles out, dropoff is 10 miles out. With the time part off, the return is 2 miles at Alex's per-mile rate.");
    } else if (id === "inside") {
      baseAlex({ perMile: 1, perMinute: 0.2, minimumFare: null });
      d.zone.center = center;
      d.zone.radius = 2;
      d.pos = { lat: center.lat, lng: center.lng, name: "Inside the zone" };
      state.trip.pickup = placeNorth(center, 0.3);
      state.trip.pickup.name = "Pickup inside the zone";
      state.trip.dropoff = placeNorth(center, 5);
      state.trip.dropoff.name = "Dropoff, 3 miles outside";
      log("Scenario: start distance is 0. The return is the whole 3 miles back to the edge.");
    } else if (id === "closer") {
      baseAlex({ perMile: 1, perMinute: 0.2, minimumFare: null });
      d.zone.center = center;
      d.zone.radius = 2;
      d.pos = placeNorth(center, 10);
      d.pos.name = "8 miles outside";
      state.trip.pickup = placeNorth(center, 9.7);
      state.trip.pickup.name = "Pickup, still far out";
      state.trip.dropoff = placeNorth(center, 4);
      state.trip.dropoff.name = "Dropoff, 2 miles outside";
      log("Scenario: start is 8 miles out, dropoff is 2 miles out. Extra distance is 0.");
    } else if (id === "home" || id === "both" || id === "clock") {
      baseAlex({ perMile: 1, perMinute: 0.2, minimumFare: null });
      d.zone.center = center;
      d.zone.radius = 2;
      d.pos = { lat: center.lat, lng: center.lng, name: "Inside the zone" };
      // Home is 4 miles south. A dropoff 2 miles north is on the zone edge, and 6 miles from home.
      d.home = Fare.destination(center, 4, 180);
      d.home.name = "Home, 4 miles south";
      state.trip.pickup = placeNorth(center, 0.2);
      state.trip.pickup.name = "Pickup in the zone";
      state.trip.dropoff = placeNorth(center, 2);
      state.trip.dropoff.name = "Dropoff on the zone edge";
      if (id === "home") {
        d.headingHome = true;
        d.clockOff = null;
        log("Scenario: heading home is on, clock-off is off. The zone return would be $0. The home return is the extra distance toward home.");
      } else if (id === "clock") {
        d.headingHome = false;
        d.clockOff = START_MIN + state.t / 60 + 12;
        state.trip.dropoff = Data.pt("lajolla");
        log("Scenario: clock-off is on, heading home is off. This La Jolla trip should be withheld. Heading home did not turn on.");
      } else {
        d.headingHome = true;
        d.clockOff = START_MIN + state.t / 60 + 12;
        state.trip.dropoff = Data.pt("lajolla");
        log("Scenario: both switches are on. Price uses home. Clock-off still withholds a ride that gets home too late. There is no combined button.");
      }
    } else if (id === "grace") {
      baseAlex({ perMile: 1.1, perMinute: 0.2, minimumFare: 8 });
      d.pos = Data.pt("hillcrest");
      var pickup = Data.pt("hillcrest");
      var dropoff = Data.pt("airport");
      var quote = buildQuote(d, pickup, dropoff);
      makeRide(d, rider("riley"), pickup, dropoff, quote, {});
      log("Scenario: Riley was auto-accepted. Use Decline, or let the window end.");
    } else {
      return { error: "Unknown scenario." };
    }
    refreshList(true);
    if (id === "hold") {
      var booked = book("alex", { force: true, skipGrace: true, confirmed: true });
      if (booked.ride) skipToDropoff();
      log("Scenario: you are at the dropoff. Drive the return and watch p and p^k. Drive away and the closest point should stay.");
    }
    return { ok: true, id: id };
  }

  function quoteAlex() {
    return buildQuote(alex(), state.trip.pickup, state.trip.dropoff);
  }

  function setClockMinutesFromNow(min) {
    if (min == null) alex().clockOff = null;
    else alex().clockOff = START_MIN + state.t / 60 + min;
  }

  function exportPrefs() {
    var d = alex();
    var j = jordan();
    return {
      q: state.q,
      op: state.op,
      speed: state.speed,
      role: state.role,
      alex: {
        perMile: d.perMile,
        perMinute: d.perMinute,
        minimumFare: d.minimumFare,
        emptyPerMile: d.emptyPerMile,
        zone: d.zone,
        home: d.home,
        headingHome: d.headingHome,
        clockOff: d.clockOff,
        chaining: d.chaining,
        chainRadius: d.chainRadius,
        minStars: d.minStars,
        acceptNewRiders: d.acceptNewRiders,
        cost: d.cost,
      },
      jordan: {
        minStars: j.minStars,
        acceptNewDrivers: j.acceptNewDrivers,
        maxWaitMin: j.maxWaitMin,
        sort: j.sort,
      },
    };
  }

  function importPrefs(p) {
    if (!p) return;
    if (p.q) state.q = Object.assign(state.q, p.q);
    if (p.op) state.op = Object.assign(state.op, p.op);
    if (p.speed) state.speed = p.speed;
    if (p.role) state.role = p.role;
    if (p.alex) Object.assign(alex(), p.alex);
    if (p.jordan) Object.assign(jordan(), p.jordan);
    refreshList(true);
  }

  reset();

  return {
    get state() {
      return state;
    },
    reset: reset,
    loadScenario: loadScenario,
    scenarios: Data.scenarios,
    places: Data.places,
    coreRules: Data.coreRules,
    driver: driver,
    rider: rider,
    profile: profile,
    buildQuote: buildQuote,
    quoteAlex: quoteAlex,
    refreshList: refreshList,
    bestMatch: bestMatch,
    listDrivers: listDrivers,
    explainOffer: explainOffer,
    book: book,
    confirmBook: confirmBook,
    advance: advance,
    jump: jump,
    arrive: arrive,
    startTrip: startTrip,
    skipToDropoff: skipToDropoff,
    letGraceEnd: letGraceEnd,
    proposeMutual: proposeMutual,
    endResponseWindows: endResponseWindows,
    saveRates: saveRates,
    requestOffline: requestOffline,
    confirmForfeit: confirmForfeit,
    goOnline: goOnline,
    setHybrid: setHybrid,
    rate: rate,
    respond: respond,
    servingRide: servingRide,
    incomingRide: incomingRide,
    riderRide: riderRide,
    holdView: holdView,
    chosenPoint: chosenPoint,
    clockLabel: clockLabel,
    homeArrivalMin: homeArrivalMin,
    minutesUntilClock: minutesUntilClock,
    setClockMinutesFromNow: setClockMinutesFromNow,
    exportPrefs: exportPrefs,
    importPrefs: importPrefs,
    driverCancel: driverCancel,
    riderCancel: riderCancel,
    riderNoShow: riderNoShow,
    leaveWait: leaveWait,
    acceptMutual: acceptMutual,
    findRide: findRide,
    log: log,
    ARRIVE_MI: ARRIVE_MI,
    LEAVE_MI: LEAVE_MI,
    START_MIN: START_MIN,
  };
});
