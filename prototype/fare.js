// Pure fare, match, and return-hold math for the throwaway mockup.
// Distances are straight-line miles standing in for a routing engine.
// Nothing here is the real app.
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.Fare = factory();
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  var EARTH_MI = 3958.7613;
  var CITY_MPH = 22;

  function clamp(n, lo, hi) {
    return Math.min(hi, Math.max(lo, n));
  }

  function roundMoney(n) {
    return Math.round((n + Number.EPSILON) * 100) / 100;
  }

  function cents(n) {
    return Math.round((n + Number.EPSILON) * 100);
  }

  function toRad(d) {
    return (d * Math.PI) / 180;
  }

  function haversineMiles(a, b) {
    var dLat = toRad(b.lat - a.lat);
    var dLng = toRad(b.lng - a.lng);
    var lat1 = toRad(a.lat);
    var lat2 = toRad(b.lat);
    var h =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
    return 2 * EARTH_MI * Math.asin(Math.min(1, Math.sqrt(h)));
  }

  function bearing(a, b) {
    var φ1 = toRad(a.lat);
    var φ2 = toRad(b.lat);
    var Δλ = toRad(b.lng - a.lng);
    var y = Math.sin(Δλ) * Math.cos(φ2);
    var x = Math.cos(φ1) * Math.sin(φ2) - Math.sin(φ1) * Math.cos(φ2) * Math.cos(Δλ);
    return (Math.atan2(y, x) * 180) / Math.PI;
  }

  function destination(from, miles, bearingDeg) {
    var δ = miles / EARTH_MI;
    var θ = toRad(bearingDeg);
    var φ1 = toRad(from.lat);
    var λ1 = toRad(from.lng);
    var φ2 = Math.asin(
      Math.sin(φ1) * Math.cos(δ) + Math.cos(φ1) * Math.sin(δ) * Math.cos(θ)
    );
    var λ2 =
      λ1 +
      Math.atan2(
        Math.sin(θ) * Math.sin(δ) * Math.cos(φ1),
        Math.cos(δ) - Math.sin(φ1) * Math.sin(φ2)
      );
    return { lat: (φ2 * 180) / Math.PI, lng: (((λ2 * 180) / Math.PI + 540) % 360) - 180 };
  }

  function moveToward(from, to, miles) {
    var d = haversineMiles(from, to);
    if (d <= miles || d === 0) return { lat: to.lat, lng: to.lng };
    return destination(from, miles, bearing(from, to));
  }

  // Point on the line from `from` toward `focus` that sits `desired` miles from focus.
  function pointAtDistanceFrom(focus, from, desired) {
    var d = haversineMiles(from, focus);
    if (d <= desired) return { lat: from.lat, lng: from.lng };
    return destination(from, d - desired, bearing(from, focus));
  }

  function cityMinutes(miles) {
    return (miles / CITY_MPH) * 60;
  }

  // Faster near the target so mile progress and time progress can differ.
  // 28 mph at the target, 18 mph once 12 miles out.
  function returnSpeedMph(distToTarget) {
    var t = clamp(distToTarget / 12, 0, 1);
    return 28 - 10 * t;
  }

  function returnMinutes(miles, distToTarget) {
    if (miles <= 0) return 0;
    return (miles / returnSpeedMph(distToTarget)) * 60;
  }

  function distanceToZoneEdge(point, zone) {
    if (!zone) return 0;
    return Math.max(0, haversineMiles(point, zone.center) - zone.radius);
  }

  function targetOf(driver) {
    if (driver.headingHome && driver.home) {
      return { kind: "home", home: driver.home, label: "home" };
    }
    return {
      kind: "zone",
      center: driver.zone.center,
      radius: driver.zone.radius,
      label: "zone edge",
    };
  }

  function distanceToTarget(point, target) {
    if (!target) return 0;
    if (target.kind === "home") return haversineMiles(point, target.home);
    return distanceToZoneEdge(point, target);
  }

  function extraDistance(startDist, dropDist) {
    return Math.max(0, dropDist - startDist);
  }

  function distanceLeft(distToTargetNow, startDist) {
    return Math.max(0, distToTargetNow - startDist);
  }

  function progress(extra, left) {
    if (extra <= 1e-9) return 0;
    return clamp((extra - left) / extra, 0, 1);
  }

  function emptyCharge(miles, minutes, mileRate, perMinute, withTime) {
    var charge = miles * mileRate + (withTime ? minutes * perMinute : 0);
    return roundMoney(charge);
  }

  function quoteFromMiles(spec) {
    var perMile = spec.perMile;
    var perMinute = spec.perMinute;
    var mileRate = spec.separateEmptyRate ? spec.emptyPerMile : perMile;
    var occupiedMin = cityMinutes(spec.occupiedMiles);
    var pickupMin = cityMinutes(spec.pickupMiles);
    var occupied = roundMoney(spec.occupiedMiles * perMile + occupiedMin * perMinute);
    var pickupCharge = emptyCharge(
      spec.pickupMiles,
      pickupMin,
      mileRate,
      perMinute,
      spec.emptyPerMinute
    );
    var startDist = spec.startDist;
    var dropDist = spec.dropDist;
    var extra = extraDistance(startDist, dropDist);
    var returnMin = extra > 0 ? returnMinutes(extra, dropDist) : 0;
    var milePart = roundMoney(extra * mileRate);
    var timePart = spec.emptyPerMinute ? roundMoney(returnMin * perMinute) : 0;
    var returnCharge = roundMoney(milePart + timePart);
    var sum = roundMoney(occupied + pickupCharge + returnCharge);
    var total = sum;
    var minimumLift = 0;
    if (spec.minimumFare != null && spec.minimumFare > total) {
      minimumLift = roundMoney(spec.minimumFare - total);
      total = roundMoney(spec.minimumFare);
    }
    var floorLift = 0;
    if (spec.earningsFloor != null && spec.earningsFloor > total) {
      floorLift = roundMoney(spec.earningsFloor - total);
      total = roundMoney(spec.earningsFloor);
    }
    return {
      occupiedMiles: spec.occupiedMiles,
      occupiedMin: occupiedMin,
      occupied: occupied,
      pickupMiles: spec.pickupMiles,
      pickupMin: pickupMin,
      pickupCharge: pickupCharge,
      startDist: startDist,
      dropDist: dropDist,
      extra: extra,
      returnMin: returnMin,
      milePart: milePart,
      timePart: timePart,
      returnCharge: returnCharge,
      sum: sum,
      minimumLift: minimumLift,
      floorLift: floorLift,
      total: total,
      perMile: perMile,
      perMinute: perMinute,
      mileRate: mileRate,
      emptyPerMinute: !!spec.emptyPerMinute,
      separateEmptyRate: !!spec.separateEmptyRate,
    };
  }

  // A chain removes the return charge. The rest of the locked total stays.
  function chainRemoveReturn(quote) {
    var next = Object.assign({}, quote);
    next.total = roundMoney(quote.total - quote.returnCharge);
    next.returnRemoved = quote.returnCharge;
    next.returnCharge = 0;
    next.milePart = 0;
    next.timePart = 0;
    next.extra = 0;
    next.returnMin = 0;
    next.chained = true;
    return next;
  }

  function partPay(part, p, k) {
    if (part <= 0) return 0;
    return part * Math.pow(clamp(p, 0, 1), k);
  }

  // Closest point is the smallest distance-left reached. Driving away does not erase it.
  // Time left is predicted drive time at that same point, not minutes spent.
  function evaluateHold(h) {
    var bestLeft = h.bestLeft;
    var bestTimeLeft = h.bestTimeLeft;
    if (h.distanceLeftNow < bestLeft - 1e-9) {
      bestLeft = h.distanceLeftNow;
      bestTimeLeft = h.timeLeftNow;
    }
    var pMile = progress(h.extra, bestLeft);
    var pTime = h.startTimeMin > 1e-9 ? clamp((h.startTimeMin - bestTimeLeft) / h.startTimeMin, 0, 1) : 0;
    var deadlineMin = h.startTimeMin * (1 + h.cushionPct / 100);
    var reached = bestLeft <= 1e-4;
    var expired = h.elapsedMin > deadlineMin + 1e-9;
    var status = "holding";
    var earnedMile = partPay(h.milePart, pMile, h.k);
    var earnedTime = partPay(h.timePart, pTime, h.k);
    if (h.forfeited) {
      status = "forfeited";
      earnedMile = 0;
      earnedTime = 0;
    } else if (reached && !expired) {
      status = "earned";
      earnedMile = h.milePart;
      earnedTime = h.timePart;
      pMile = 1;
      pTime = h.timePart > 0 || h.startTimeMin > 0 ? 1 : pTime;
    } else if (expired) {
      status = "partial";
    }
    var earned = roundMoney(earnedMile + earnedTime);
    var held = roundMoney(h.milePart + h.timePart);
    return {
      bestLeft: bestLeft,
      bestTimeLeft: bestTimeLeft,
      pMile: pMile,
      pTime: pTime,
      pMilePow: Math.pow(pMile, h.k),
      pTimePow: Math.pow(pTime, h.k),
      earnedMile: earnedMile,
      earnedTime: earnedTime,
      earned: earned,
      released: roundMoney(Math.max(0, held - earned)),
      held: held,
      deadlineMin: deadlineMin,
      status: status,
      reached: reached,
      expired: expired,
    };
  }

  // Booking during the return uses the booking point as the closest point.
  function payoffAtPoint(spec) {
    var left = distanceLeft(spec.distToTarget, spec.startDist);
    var timeLeft = left > 0 ? returnMinutes(left, spec.distToTarget) : 0;
    return evaluateHold({
      extra: spec.extra,
      milePart: spec.milePart,
      timePart: spec.timePart,
      k: spec.k,
      cushionPct: spec.cushionPct,
      startTimeMin: spec.startTimeMin,
      elapsedMin: spec.elapsedMin || 0,
      distanceLeftNow: left,
      timeLeftNow: timeLeft,
      bestLeft: left,
      bestTimeLeft: timeLeft,
      forfeited: false,
    });
  }

  function isNew(reviewCount, threshold) {
    return reviewCount < threshold;
  }

  function canMatch(rider, driver, threshold) {
    var riderNew = isNew(rider.reviewCount, threshold);
    var driverNew = isNew(driver.reviewCount, threshold);
    if (driverNew) {
      if (!rider.acceptNewDrivers) return false;
    } else if (rider.minStars != null && driver.stars + 1e-9 < rider.minStars) {
      return false;
    }
    if (riderNew) {
      if (!driver.acceptNewRiders) return false;
    } else if (driver.minStars != null && rider.stars + 1e-9 < driver.minStars) {
      return false;
    }
    return true;
  }

  function applyResponse(review, response) {
    if (review.removed) return review;
    var next = Object.assign({}, review);
    if (response === "glitch") {
      if (!review.automatic) return review;
      next.removed = true;
      next.counts = false;
      next.status = "glitch";
      return next;
    }
    if (review.automatic) {
      next.status = response === "noresponse" ? "noresponse" : response;
      next.counts = true;
      next.stars = review.starsWritten;
      return next;
    }
    if (response === "confirm" || response === "noresponse") {
      next.status = response;
      next.counts = true;
      next.stars = review.starsWritten;
      return next;
    }
    if (response === "decline" || response === "na") {
      next.status = response === "decline" ? "declined" : "na";
      next.counts = false;
      next.stars = null;
      return next;
    }
    return review;
  }

  function starSummary(reviews) {
    var active = reviews.filter(function (r) {
      return !r.removed;
    });
    var counted = active.filter(function (r) {
      return r.counts && r.stars != null;
    });
    var avg = null;
    if (counted.length) {
      avg =
        counted.reduce(function (s, r) {
          return s + r.stars;
        }, 0) / counted.length;
    }
    var manual = active.filter(function (r) {
      return !r.automatic;
    });
    var declined = manual.filter(function (r) {
      return r.status === "declined" || r.status === "na";
    });
    return {
      avg: avg,
      count: counted.length,
      declined: declined.length,
      manualReceived: manual.length,
    };
  }

  function trueCostPerMile(inp) {
    var car =
      (inp.carPrice - (inp.useResale ? inp.resale : 0)) / inp.lifetimeMiles;
    var fuel = inp.fuelPrice / inp.mpg;
    var fixed = inp.yearlyFixed / inp.yearlyMiles;
    var cost = car + fuel + inp.maintenancePerMile + fixed;
    return {
      car: car,
      fuel: fuel,
      maintenance: inp.maintenancePerMile,
      fixed: fixed,
      cost: cost,
      suggested: cost + inp.earningsWanted,
    };
  }

  function mutualCharge(perMile, perMinute, milesDriven, minutesDriven) {
    return roundMoney(milesDriven * perMile + minutesDriven * perMinute);
  }

  function clockOffBlocks(arrivalMinFromNow, minutesUntilClockOff) {
    if (minutesUntilClockOff == null) return false;
    return arrivalMinFromNow > minutesUntilClockOff + 1e-9;
  }

  // Where the driver has to reach to finish the extra drive.
  function returnAim(from, target, startDist) {
    if (target.kind === "home") return pointAtDistanceFrom(target.home, from, startDist);
    var desiredFromCenter = target.radius + startDist;
    return pointAtDistanceFrom(target.center, from, desiredFromCenter);
  }

  function money(n) {
    var v = roundMoney(n);
    var sign = v < 0 ? "-" : "";
    return sign + "$" + Math.abs(v).toFixed(2);
  }

  function milesText(n) {
    return (Math.round(n * 100) / 100).toFixed(2);
  }

  return {
    CITY_MPH: CITY_MPH,
    clamp: clamp,
    roundMoney: roundMoney,
    cents: cents,
    haversineMiles: haversineMiles,
    bearing: bearing,
    destination: destination,
    moveToward: moveToward,
    cityMinutes: cityMinutes,
    returnSpeedMph: returnSpeedMph,
    returnMinutes: returnMinutes,
    distanceToZoneEdge: distanceToZoneEdge,
    targetOf: targetOf,
    distanceToTarget: distanceToTarget,
    extraDistance: extraDistance,
    distanceLeft: distanceLeft,
    progress: progress,
    quoteFromMiles: quoteFromMiles,
    chainRemoveReturn: chainRemoveReturn,
    partPay: partPay,
    evaluateHold: evaluateHold,
    payoffAtPoint: payoffAtPoint,
    isNew: isNew,
    canMatch: canMatch,
    applyResponse: applyResponse,
    starSummary: starSummary,
    trueCostPerMile: trueCostPerMile,
    mutualCharge: mutualCharge,
    clockOffBlocks: clockOffBlocks,
    returnAim: returnAim,
    money: money,
    milesText: milesText,
  };
});
