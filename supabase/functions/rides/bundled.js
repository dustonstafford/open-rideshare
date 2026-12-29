// packages/engine/src/errors.ts
var EngineError = class extends Error {
  code;
  constructor(code, message) {
    super(message);
    this.name = "EngineError";
    this.code = code;
  }
};

// packages/engine/src/money.ts
var MICROCENTS_PER_CENT = 1e6;
var PPM_SCALE = 1e6;
var METERS_PER_MILE_NUMERATOR = 1609344;
function assertInt(n, name) {
  if (typeof n !== "number" || !Number.isSafeInteger(n)) {
    throw new EngineError("NOT_INTEGER", `${name} must be a safe integer`);
  }
}
function assertNonNegativeInt(n, name) {
  assertInt(n, name);
  if (n < 0) throw new EngineError("NEGATIVE", `${name} must be >= 0`);
}
function roundDivHalfAway(numer, denom) {
  if (denom === 0n) throw new EngineError("DIV_ZERO", "division by zero");
  const negative = numer < 0n !== denom < 0n;
  const a = numer < 0n ? -numer : numer;
  const b = denom < 0n ? -denom : denom;
  const quotient = a / b;
  const remainder = a % b;
  const rounded = remainder * 2n >= b ? quotient + 1n : quotient;
  return negative ? -rounded : rounded;
}
function mileChargeMicro(microcentsPerMile, milliMiles) {
  assertInt(microcentsPerMile, "microcentsPerMile");
  assertNonNegativeInt(milliMiles, "milliMiles");
  return roundDivHalfAway(BigInt(microcentsPerMile) * BigInt(milliMiles), 1000n);
}
function minuteChargeMicro(microcentsPerMinute, seconds) {
  assertInt(microcentsPerMinute, "microcentsPerMinute");
  assertNonNegativeInt(seconds, "seconds");
  return roundDivHalfAway(BigInt(microcentsPerMinute) * BigInt(seconds), 60n);
}
function applyPpm(cents, ppm) {
  assertInt(cents, "cents");
  assertInt(ppm, "ppm");
  return Number(roundDivHalfAway(BigInt(cents) * BigInt(ppm), BigInt(PPM_SCALE)));
}
function sumCents(amounts) {
  let total = 0;
  for (const amount of amounts) {
    assertInt(amount, "cents");
    total += amount;
  }
  return total;
}
function metersToMilliMiles(meters) {
  assertNonNegativeInt(meters, "meters");
  return Number(
    roundDivHalfAway(BigInt(meters) * 1000000n, BigInt(METERS_PER_MILE_NUMERATOR))
  );
}
function grossUp(input) {
  assertNonNegativeInt(input.preFeeCents, "preFeeCents");
  let ppm = 0;
  let fixed = 0;
  for (const part of input.parts) {
    assertNonNegativeInt(part.ppm, `${part.id} ppm`);
    assertNonNegativeInt(part.fixedCents, `${part.id} fixedCents`);
    ppm += part.ppm;
    fixed += part.fixedCents;
  }
  if (ppm >= PPM_SCALE) {
    throw new EngineError("BAD_RATE", "combined percentage must be under 100%");
  }
  if (input.parts.length === 0 || ppm === 0 && fixed === 0) {
    return { totalCents: input.preFeeCents, fees: input.parts.map((part) => ({ id: part.id, cents: 0 })) };
  }
  if (input.preFeeCents === 0) {
    return { totalCents: 0, fees: input.parts.map((part) => ({ id: part.id, cents: 0 })) };
  }
  if (ppm === 0) {
    return {
      totalCents: input.preFeeCents + fixed,
      fees: input.parts.map((part) => ({ id: part.id, cents: part.fixedCents }))
    };
  }
  const denom = PPM_SCALE - ppm;
  const upper = Number(
    (BigInt(input.preFeeCents + fixed) * BigInt(PPM_SCALE) + BigInt(denom) - 1n) / BigInt(denom)
  ) + 3 + input.parts.length;
  const lower = input.preFeeCents + fixed;
  for (let total = lower; total <= upper; total += 1) {
    const raw = input.parts.map((part) => ({
      id: part.id,
      cents: Number(roundDivHalfAway(BigInt(total) * BigInt(part.ppm), BigInt(PPM_SCALE))) + part.fixedCents
    }));
    const rawSum = raw.reduce((sum, part) => sum + part.cents, 0);
    if (total - rawSum >= input.preFeeCents) {
      const feeTotal = total - input.preFeeCents;
      const slack = feeTotal - rawSum;
      const last = raw[raw.length - 1];
      if (last && slack !== 0) last.cents += slack;
      if (raw.some((part) => part.cents < 0)) {
        throw new EngineError("GROSS_UP", "gross-up split went negative");
      }
      return { totalCents: total, fees: raw };
    }
  }
  throw new EngineError("GROSS_UP", "could not cover the pre-fee amount");
}

// packages/engine/src/config.ts
var NEW_USER_REVIEW_COUNT_MIN = 1;
var NEW_USER_REVIEW_COUNT_MAX = 20;
var OPERATOR_MARGIN_CAP_PPM = 5e4;
var DEFAULT_ENGINE_CONFIG = {
  wageModuleEnabled: false,
  floorPerMileMicrocents: 0,
  floorPerMinuteMicrocents: 0,
  ceilingPerMileMicrocents: null,
  ceilingPerMinuteMicrocents: null,
  earningsPeriodDays: null,
  insuranceModuleEnabled: false,
  returnChargesPerMinute: true,
  returnPayKMilli: 2e3,
  trafficCushionPpm: 0,
  perRideFixedCostCapCents: null,
  onboardingFrontLoadRides: 5,
  trueUpMaxRelativeChangePpm: 25e4,
  trueUpSpreadPeriods: 3,
  usageRecencyWeights: [8, 4, 2, 1],
  demandRatioThresholdMilli: 1e3,
  demandPremiumCapPpm: 5e5,
  demandPremiumCapMinPpm: 0,
  demandPremiumCapMaxPpm: PPM_SCALE,
  demandPremiumSlopePpm: PPM_SCALE,
  demandPremiumSmoothingAlphaPpm: 3e5,
  demandPremiumSmoothingIntervalSeconds: 60,
  hotspotMinDistinctRiders: 5,
  hotspotMinUnmet: 1,
  minimumReviewsForRating: 5,
  tipsEnabled: true,
  cardFeeAppliesToTip: true,
  operatorMarginPpm: 0,
  cardProcessing: null,
  offAppCancelFeeCents: null,
  payoutHoldDays: 3,
  payoutTiming: "after_hold",
  gpsGapSeconds: 30,
  gpsMaxSpeedMps: 45,
  bestMatchCentsPerSecondOfWait: 1,
  bestMatchCentsPerStarBelowFive: 50,
  fixedCostMileSharePpm: 5e5
};

// packages/engine/src/measure.ts
var EARTH_RADIUS_M = 6371e3;
function assertLatLng(point2, name) {
  if (!Number.isFinite(point2.lat) || point2.lat < -90 || point2.lat > 90) {
    throw new EngineError("BAD_COORDINATE", `${name} latitude is out of range`);
  }
  if (!Number.isFinite(point2.lng) || point2.lng < -180 || point2.lng > 180) {
    throw new EngineError("BAD_COORDINATE", `${name} longitude is out of range`);
  }
}
function haversineMeters(a, b) {
  assertLatLng(a, "start");
  assertLatLng(b, "end");
  const toRad = (degrees) => degrees * Math.PI / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  const meters = 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)));
  return Number(roundDivHalfAway(BigInt(Math.round(meters * 1e3)), 1000n));
}

// packages/engine/src/pickup-wait.ts
var MIN_PICKUP_GRACE_MINUTES = 0;
var MAX_PICKUP_GRACE_MINUTES = 5;
var MIN_MAX_EXTRA_PICKUP_WAIT_MINUTES = 0;
var MAX_MAX_EXTRA_PICKUP_WAIT_MINUTES = 20;
function assertPickupGraceMinutes(minutes) {
  if (!Number.isSafeInteger(minutes) || minutes < MIN_PICKUP_GRACE_MINUTES || minutes > MAX_PICKUP_GRACE_MINUTES) {
    throw new EngineError("BAD_CONFIG", "pickup grace must be a whole number of minutes from 0 to 5");
  }
}
function assertPickupGraceSeconds(seconds) {
  if (!Number.isSafeInteger(seconds) || seconds % 60 !== 0) {
    throw new EngineError("BAD_CONFIG", "pickup grace must be a whole number of minutes from 0 to 5");
  }
  assertPickupGraceMinutes(seconds / 60);
}
function assertMaxExtraPickupWaitSeconds(seconds) {
  if (!Number.isSafeInteger(seconds) || seconds % 60 !== 0) {
    throw new EngineError("BAD_CONFIG", "max extra pickup wait must be a whole number of minutes from 0 to 20");
  }
  assertMaxExtraPickupWaitMinutes(seconds / 60);
}
function assertMaxExtraPickupWaitMinutes(minutes) {
  if (!Number.isSafeInteger(minutes) || minutes < MIN_MAX_EXTRA_PICKUP_WAIT_MINUTES || minutes > MAX_MAX_EXTRA_PICKUP_WAIT_MINUTES) {
    throw new EngineError("BAD_CONFIG", "max extra pickup wait must be a whole number of minutes from 0 to 20");
  }
}

// packages/engine/src/return-hold.ts
function extraDistanceMilli(bookingMilliMiles, dropoffMilliMiles) {
  assertNonNegativeInt(bookingMilliMiles, "bookingMilliMiles");
  assertNonNegativeInt(dropoffMilliMiles, "dropoffMilliMiles");
  return Math.max(0, dropoffMilliMiles - bookingMilliMiles);
}

// packages/engine/src/operatorFee.ts
function wholeCents(value, name) {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new EngineError("BAD_CONFIG", `${name} must be a non-negative integer number of cents`);
  }
}
function operatorFeeCents(fee, kind) {
  wholeCents(fee.humanCents, "humanCents");
  if (fee.autonomousCents !== null) wholeCents(fee.autonomousCents, "autonomousCents");
  if (kind === "autonomous") return fee.autonomousCents ?? fee.humanCents;
  return fee.humanCents;
}
function operatorTripFeeLine(cents, kind) {
  wholeCents(cents, "cents");
  if (cents === 0) return null;
  return {
    id: "operator-trip-fee",
    label: kind === "autonomous" ? "Self-driving operator fee" : "Operator fee",
    costType: "other",
    coverageType: null,
    perDriverFixed: false,
    kind: "per_ride",
    scope: null,
    microcentsPerMile: 0,
    microcentsPerMinute: 0,
    cents,
    ppm: 0,
    matched: true,
    reason: "Operator per-ride fee for this vehicle kind"
  };
}

// packages/engine/src/fare.ts
function usageCents(micro) {
  return Number(roundDivHalfAway(micro, BigInt(MICROCENTS_PER_CENT)));
}
function cap(id, cents, caps) {
  const max = caps?.[id];
  if (max === void 0) return cents;
  return Math.min(cents, max);
}
function engagedMiles(trip, scope) {
  if (scope === "on_trip") return trip.occupiedMilliMiles;
  if (scope === "engaged_and_return") {
    return trip.occupiedMilliMiles + trip.pickupMilliMiles + trip.returnExtraMilliMiles;
  }
  return trip.occupiedMilliMiles + trip.pickupMilliMiles;
}
function engagedSeconds(trip, scope) {
  if (scope === "on_trip") return trip.occupiedSeconds;
  if (scope === "engaged_and_return") {
    return trip.occupiedSeconds + trip.pickupSeconds + trip.returnExtraSeconds;
  }
  return trip.occupiedSeconds + trip.pickupSeconds;
}
function checkTrip(trip) {
  assertNonNegativeInt(trip.occupiedMilliMiles, "occupiedMilliMiles");
  assertNonNegativeInt(trip.occupiedSeconds, "occupiedSeconds");
  assertNonNegativeInt(trip.pickupMilliMiles, "pickupMilliMiles");
  assertNonNegativeInt(trip.pickupSeconds, "pickupSeconds");
  assertNonNegativeInt(trip.returnExtraMilliMiles, "returnExtraMilliMiles");
  assertNonNegativeInt(trip.returnExtraSeconds, "returnExtraSeconds");
  assertNonNegativeInt(trip.stopWaitSeconds, "stopWaitSeconds");
  assertNonNegativeInt(trip.pickupWaitSeconds, "pickupWaitSeconds");
}
var DRIVER_LINE_IDS = [
  "driver-occupied-mile",
  "driver-occupied-minute",
  "driver-pickup",
  "driver-minimum",
  "driver-return",
  "driver-stop-wait",
  "driver-demand",
  "operator-margin"
];
function priceFare(input) {
  checkTrip(input.trip);
  assertNonNegativeInt(input.driver.perMileMicrocents, "perMileMicrocents");
  assertNonNegativeInt(input.driver.perMinuteMicrocents, "perMinuteMicrocents");
  assertNonNegativeInt(input.demandPremiumPpm, "demandPremiumPpm");
  const marginPpm = input.operatorMarginPpm ?? 0;
  assertNonNegativeInt(marginPpm, "operatorMarginPpm");
  if (marginPpm > OPERATOR_MARGIN_CAP_PPM) {
    throw new EngineError("MARGIN_CAP", "operator margin cannot exceed 5% of the fare before the margin");
  }
  if (input.driver.minimumFareCents !== null) {
    assertNonNegativeInt(input.driver.minimumFareCents, "minimumFareCents");
  }
  const tip = input.tipCents ?? 0;
  assertNonNegativeInt(tip, "tipCents");
  if (input.perRideFixedCostCapCents != null) {
    assertNonNegativeInt(input.perRideFixedCostCapCents, "perRideFixedCostCapCents");
  }
  const occupiedMile = cap(
    "driver-occupied-mile",
    usageCents(mileChargeMicro(input.driver.perMileMicrocents, input.trip.occupiedMilliMiles)),
    input.caps
  );
  const occupiedMinute = cap(
    "driver-occupied-minute",
    usageCents(minuteChargeMicro(input.driver.perMinuteMicrocents, input.trip.occupiedSeconds)),
    input.caps
  );
  const pickup = cap(
    "driver-pickup",
    usageCents(
      mileChargeMicro(input.driver.perMileMicrocents, input.trip.pickupMilliMiles) + minuteChargeMicro(input.driver.perMinuteMicrocents, input.trip.pickupSeconds)
    ),
    input.caps
  );
  const stopWait = cap(
    "driver-stop-wait",
    usageCents(minuteChargeMicro(input.driver.perMinuteMicrocents, input.trip.stopWaitSeconds)),
    input.caps
  );
  const pickupWait = usageCents(
    minuteChargeMicro(input.driver.perMinuteMicrocents, input.trip.pickupWaitSeconds)
  );
  const returnHold = cap(
    "driver-return",
    usageCents(mileChargeMicro(input.driver.perMileMicrocents, input.trip.returnExtraMilliMiles)) + (input.returnChargesPerMinute ? usageCents(minuteChargeMicro(input.driver.perMinuteMicrocents, input.trip.returnExtraSeconds)) : 0),
    input.caps
  );
  const usageSum = occupiedMile + occupiedMinute + pickup + stopWait + pickupWait + returnHold;
  const minimum = input.driver.minimumFareCents;
  let minimumLift = minimum !== null && usageSum < minimum ? minimum - usageSum : 0;
  minimumLift = cap("driver-minimum", minimumLift, input.caps);
  const earnedReturn = input.returnEarnedCents === null || input.returnEarnedCents === void 0 ? returnHold : input.returnEarnedCents;
  assertNonNegativeInt(earnedReturn, "returnEarnedCents");
  if (earnedReturn > returnHold) {
    throw new EngineError("BAD_RETURN", "earned return cannot exceed the hold");
  }
  const demandBase = occupiedMile + occupiedMinute + pickup + stopWait + pickupWait + minimumLift + earnedReturn;
  const demand = cap("driver-demand", applyPpm(demandBase, input.demandPremiumPpm), input.caps);
  const lines = [];
  const add = (line) => {
    if (line.cents !== 0) lines.push(line);
  };
  add({ id: "driver-occupied-mile", label: "Distance", side: "driver", costType: null, cents: occupiedMile });
  add({ id: "driver-occupied-minute", label: "Time", side: "driver", costType: null, cents: occupiedMinute });
  add({ id: "driver-pickup", label: "Pickup drive", side: "driver", costType: null, cents: pickup });
  add({ id: "driver-stop-wait", label: "Stop wait", side: "driver", costType: null, cents: stopWait });
  add({ id: "driver-pickup-wait", label: "Pickup wait", side: "driver", costType: null, cents: pickupWait });
  add({ id: "driver-minimum", label: "Minimum fare", side: "driver", costType: null, cents: minimumLift });
  add({ id: "driver-return", label: "Return", side: "driver", costType: null, cents: returnHold });
  add({
    id: "driver-demand",
    label: "High-demand adjustment",
    side: "driver",
    costType: null,
    cents: demand
  });
  const driverFareBase = demandBase + demand;
  let preMargin = driverFareBase + (returnHold - earnedReturn);
  const fixedIds = /* @__PURE__ */ new Set();
  for (const operatorLine of input.operatorLines) {
    if (operatorLine.kind === "percentage_total") continue;
    let cents = 0;
    if (operatorLine.kind === "per_mile") {
      cents = usageCents(mileChargeMicro(operatorLine.microcentsPerMile, engagedMiles(input.trip, operatorLine.scope)));
    } else if (operatorLine.kind === "per_minute") {
      cents = usageCents(
        minuteChargeMicro(operatorLine.microcentsPerMinute, engagedSeconds(input.trip, operatorLine.scope))
      );
    } else if (operatorLine.kind === "per_ride") {
      cents = operatorLine.cents;
    } else if (operatorLine.kind === "regulator_per_trip") {
      cents = operatorLine.cents;
    } else if (operatorLine.kind === "percentage_driver_fares") {
      cents = applyPpm(driverFareBase, operatorLine.ppm);
    } else if (operatorLine.kind === "percentage_custom") {
      const base = input.customBasesCents?.[operatorLine.id];
      if (base === void 0) {
        throw new EngineError("MISSING_BASE", `${operatorLine.id} needs its named base`);
      }
      cents = applyPpm(base, operatorLine.ppm);
    }
    cents = cap(operatorLine.id, cents, input.caps);
    add({
      id: operatorLine.id,
      label: operatorLine.label,
      side: "operator",
      costType: operatorLine.costType,
      cents
    });
    preMargin += cents;
    if (operatorLine.perDriverFixed) fixedIds.add(operatorLine.id);
  }
  let fixedCostCarryCents = 0;
  if (input.perRideFixedCostCapCents != null && fixedIds.size > 0) {
    const fixed = lines.filter((line) => fixedIds.has(line.id));
    const fixedSum = sumCents(fixed.map((line) => line.cents));
    if (fixedSum > input.perRideFixedCostCapCents) {
      let excess = fixedSum - input.perRideFixedCostCapCents;
      fixedCostCarryCents = excess;
      for (let i = fixed.length - 1; i >= 0 && excess > 0; i -= 1) {
        const line = fixed[i];
        if (!line) continue;
        const cut = Math.min(line.cents, excess);
        line.cents -= cut;
        excess -= cut;
        preMargin -= cut;
      }
      for (let i = lines.length - 1; i >= 0; i -= 1) {
        const line = lines[i];
        if (line && line.cents === 0) lines.splice(i, 1);
      }
    }
  }
  if (input.showReturnRelease && returnHold !== earnedReturn) {
    lines.push({
      id: "return-hold-released",
      label: "Return hold released",
      side: "discount",
      costType: null,
      cents: earnedReturn - returnHold
    });
    preMargin -= returnHold - earnedReturn;
  }
  const margin = cap("operator-margin", applyPpm(Math.max(0, preMargin), marginPpm), input.caps);
  add({
    id: "operator-margin",
    label: "Operator margin",
    side: "operator",
    costType: "margin",
    cents: margin
  });
  const preCard = preMargin + margin;
  const cardAppliesToTip = input.cardFeeAppliesToTip ?? true;
  const fareParts = [];
  if (input.card && (input.card.ppm > 0 || input.card.fixedCents > 0)) {
    fareParts.push({ id: "card-processing", ppm: input.card.ppm, fixedCents: input.card.fixedCents });
  }
  for (const operatorLine of input.operatorLines) {
    if (operatorLine.kind === "percentage_total" && operatorLine.ppm > 0) {
      fareParts.push({ id: operatorLine.id, ppm: operatorLine.ppm, fixedCents: 0 });
    }
  }
  const fareGross = grossUp({ preFeeCents: Math.max(0, preCard), parts: fareParts });
  const percentageFees = fareGross.fees.filter((fee) => fee.id !== "card-processing");
  let fees = fareGross.fees;
  if (tip > 0 && cardAppliesToTip && input.card && (input.card.ppm > 0 || input.card.fixedCents > 0)) {
    const percentageSum = sumCents(percentageFees.map((fee) => fee.cents));
    const tipped = grossUp({
      preFeeCents: Math.max(0, preCard) + percentageSum + tip,
      parts: [{ id: "card-processing", ppm: input.card.ppm, fixedCents: input.card.fixedCents }]
    });
    fees = [...tipped.fees, ...percentageFees];
  }
  for (const fee of fees) {
    const operatorLine = input.operatorLines.find((line) => line.id === fee.id);
    const isCard = fee.id === "card-processing";
    add({
      id: fee.id,
      label: isCard ? "Card processing" : operatorLine?.label ?? fee.id,
      side: isCard ? "processor" : "operator",
      costType: isCard ? "card_processing" : operatorLine?.costType ?? "other",
      cents: fee.cents
    });
  }
  if (tip > 0) {
    add({ id: "tip", label: "Tip", side: "driver", costType: null, cents: tip });
  }
  const totalCents = sumCents(lines.map((line) => line.cents));
  const fareCents = fareGross.totalCents;
  return {
    lines,
    totalCents,
    returnHoldCents: returnHold,
    demandPremiumPpm: input.demandPremiumPpm,
    fareCents,
    fixedCostCarryCents,
    operatorMarginCents: margin
  };
}
function quoteFare(input) {
  const priced = priceFare({ ...input, showReturnRelease: false, tipCents: 0, returnEarnedCents: null });
  const lineCaps = {};
  for (const id of DRIVER_LINE_IDS) {
    lineCaps[id] = priced.lines.find((line) => line.id === id)?.cents ?? 0;
  }
  for (const operatorLine of input.operatorLines) {
    lineCaps[operatorLine.id] = priced.lines.find((line) => line.id === operatorLine.id)?.cents ?? 0;
  }
  lineCaps["driver-return"] = priced.returnHoldCents;
  return {
    ...priced,
    maxCents: priced.totalCents,
    driver: input.driver,
    trip: input.trip,
    returnChargesPerMinute: input.returnChargesPerMinute,
    operatorLines: [...input.operatorLines],
    card: input.card,
    customBasesCents: input.customBasesCents ?? {},
    lineCaps,
    operatorMarginPpm: input.operatorMarginPpm ?? 0,
    perRideFixedCostCapCents: input.perRideFixedCostCapCents ?? null
  };
}
function settleFare(input) {
  const tipsEnabled = input.tipsEnabled ?? true;
  const tip = tipsEnabled ? input.tipCents ?? 0 : 0;
  const measured = {
    ...input.quote.trip,
    occupiedMilliMiles: input.measured.occupiedMilliMiles,
    occupiedSeconds: input.measured.occupiedSeconds,
    pickupMilliMiles: input.measured.pickupMilliMiles,
    pickupSeconds: input.measured.pickupSeconds,
    stopWaitSeconds: input.measured.stopWaitSeconds ?? input.quote.trip.stopWaitSeconds,
    pickupWaitSeconds: input.measured.pickupWaitSeconds ?? input.quote.trip.pickupWaitSeconds
  };
  return priceFare({
    driver: input.quote.driver,
    trip: measured,
    returnChargesPerMinute: input.quote.returnChargesPerMinute,
    operatorLines: input.quote.operatorLines,
    demandPremiumPpm: input.quote.demandPremiumPpm,
    card: input.quote.card,
    customBasesCents: input.quote.customBasesCents,
    caps: input.quote.lineCaps,
    returnEarnedCents: input.returnEarnedCents,
    tipCents: tip,
    cardFeeAppliesToTip: input.cardFeeAppliesToTip ?? true,
    showReturnRelease: true,
    operatorMarginPpm: input.quote.operatorMarginPpm,
    perRideFixedCostCapCents: input.quote.perRideFixedCostCapCents
  });
}
function settlementSplit(lines) {
  const split = { driverCents: 0, operatorCents: 0, processorCents: 0 };
  for (const line of lines) {
    if (line.side === "driver" || line.side === "discount") split.driverCents += line.cents;
    else if (line.side === "operator") split.operatorCents += line.cents;
    else split.processorCents += line.cents;
  }
  return split;
}

// packages/engine/src/stops.ts
function checkLeg(leg, name) {
  assertNonNegativeInt(leg.milliMiles, `${name} milliMiles`);
  assertNonNegativeInt(leg.seconds, `${name} seconds`);
}
function billedStopWaitSeconds(requestedSeconds, maxWaitSeconds) {
  assertNonNegativeInt(requestedSeconds, "requestedSeconds");
  if (maxWaitSeconds === null) return 0;
  assertNonNegativeInt(maxWaitSeconds, "maxWaitSeconds");
  return Math.min(requestedSeconds, maxWaitSeconds);
}
function foldRoute(legs) {
  let milliMiles = 0;
  let seconds = 0;
  for (const leg of legs) {
    checkLeg(leg, "leg");
    milliMiles += leg.milliMiles;
    seconds += leg.seconds;
  }
  return { milliMiles, seconds };
}
function assertNoOperatorStopFee(lines) {
  for (const line of lines) {
    if (line.id === "operator-stop" || line.id === "operator-wait") {
      throw new EngineError("STOP_FEE", "there is no operator fee for a stop or a wait");
    }
  }
}

// packages/engine/src/matching.ts
var MILLI_STARS_SCALE = 1e3;
function ratingState(person, minimumReviews) {
  assertNonNegativeInt(person.reviewCount, "reviewCount");
  if (minimumReviews < 1) throw new EngineError("BAD_CONFIG", "minimum reviews must be at least 1");
  if (person.reviewCount < minimumReviews) return { status: "new", averageMilliStars: null };
  if (person.averageMilliStars === null) {
    throw new EngineError("BAD_INPUT", "a rated person needs an average");
  }
  assertNonNegativeInt(person.averageMilliStars, "averageMilliStars");
  return { status: "rated", averageMilliStars: person.averageMilliStars };
}
function passesRating(input) {
  const state = ratingState(input.person, input.minimumReviews);
  if (state.status === "new") return input.includeNew;
  if (input.minimumMilliStars === null) return true;
  return (state.averageMilliStars ?? 0) >= input.minimumMilliStars;
}
function score(option, input, state) {
  if (input.mode === "cheapest") return option.totalFareCents;
  if (input.mode === "fastest_pickup") return option.pickupSeconds;
  if (input.mode === "earliest_dropoff") return option.dropoffSeconds;
  let value = option.totalFareCents + option.pickupSeconds * input.bestMatchCentsPerSecondOfWait;
  if (state.status === "rated" && state.averageMilliStars !== null) {
    const below = Math.max(0, 5 * MILLI_STARS_SCALE - state.averageMilliStars);
    const penalty = Number(
      roundDivHalfAway(
        BigInt(below) * BigInt(input.bestMatchCentsPerStarBelowFive),
        BigInt(MILLI_STARS_SCALE)
      )
    );
    value += penalty;
  }
  return value;
}
function matchDrivers(input) {
  assertNonNegativeInt(input.minimumSeats, "minimumSeats");
  if (input.maxPickupSeconds !== null) assertNonNegativeInt(input.maxPickupSeconds, "maxPickupSeconds");
  const riderOk = passesRating({
    person: input.rider,
    minimumMilliStars: input.minimumRiderRatingMilliStars,
    includeNew: input.includeNewRiders,
    minimumReviews: input.minimumReviews
  });
  if (!riderOk) return { options: [], preselectedDriverId: null };
  const listed = [];
  for (const candidate of input.candidates) {
    if (!candidate.driverId) throw new EngineError("BAD_INPUT", "driver id is required");
    if (!candidate.vehicle.make || !candidate.vehicle.model) {
      throw new EngineError("BAD_INPUT", "make and model are required display fields");
    }
    assertNonNegativeInt(candidate.vehicle.seats, "seats");
    assertNonNegativeInt(candidate.pickupSeconds, "pickupSeconds");
    assertNonNegativeInt(candidate.dropoffSeconds, "dropoffSeconds");
    assertNonNegativeInt(candidate.totalFareCents, "totalFareCents");
    if (candidate.vehicle.seats < input.minimumSeats) continue;
    if (input.maxPickupSeconds !== null && candidate.pickupSeconds > input.maxPickupSeconds) continue;
    if (input.requiresStops && !candidate.acceptsStops) continue;
    const driverPasses = passesRating({
      person: candidate.rating,
      minimumMilliStars: input.minimumDriverRatingMilliStars,
      includeNew: input.includeNewDrivers,
      minimumReviews: input.minimumReviews
    });
    if (!driverPasses) continue;
    const state = ratingState(candidate.rating, input.minimumReviews);
    listed.push({
      sort: score(candidate, input, state),
      option: {
        driverId: candidate.driverId,
        make: candidate.vehicle.make,
        model: candidate.vehicle.model,
        seats: candidate.vehicle.seats,
        pickupSeconds: candidate.pickupSeconds,
        dropoffSeconds: candidate.dropoffSeconds,
        totalFareCents: candidate.totalFareCents,
        ratingStatus: state.status,
        averageMilliStars: state.averageMilliStars,
        preselected: false
      }
    });
  }
  listed.sort((a, b) => a.sort - b.sort || (a.option.driverId < b.option.driverId ? -1 : a.option.driverId > b.option.driverId ? 1 : 0));
  const options = listed.map((row, index) => ({ ...row.option, preselected: index === 0 }));
  return {
    options,
    preselectedDriverId: options[0]?.driverId ?? null
  };
}

// packages/matching/src/errors.ts
var MatchingError = class extends Error {
  code;
  constructor(code, message) {
    super(message);
    this.name = "MatchingError";
    this.code = code;
  }
};

// packages/matching/src/settings.ts
var DEFAULT_MATCHING_SETTINGS = {
  declineGraceSeconds: 45,
  maxSearchEtaSeconds: null,
  maxSearchRadiusMeters: null,
  maxFallbacks: null,
  riderNoShowWaitSeconds: 5 * 60,
  driverNoShowStartSeconds: 3 * 60,
  driverNoShowSlipSeconds: 10 * 60,
  standbyNoticeLimit: 3,
  maxLocationAgeSeconds: 30,
  standbyWindowSeconds: 30,
  cancelsBeforeOffline: 2,
  minimumReviews: DEFAULT_ENGINE_CONFIG.minimumReviewsForRating,
  bestMatchCentsPerSecondOfWait: DEFAULT_ENGINE_CONFIG.bestMatchCentsPerSecondOfWait,
  bestMatchCentsPerStarBelowFive: DEFAULT_ENGINE_CONFIG.bestMatchCentsPerStarBelowFive,
  returnChargesPerMinute: DEFAULT_ENGINE_CONFIG.returnChargesPerMinute,
  offAppCancelFeeCents: DEFAULT_ENGINE_CONFIG.offAppCancelFeeCents,
  operatorMarginPpm: DEFAULT_ENGINE_CONFIG.operatorMarginPpm,
  card: DEFAULT_ENGINE_CONFIG.cardProcessing,
  perRideFixedCostCapCents: DEFAULT_ENGINE_CONFIG.perRideFixedCostCapCents,
  humanOperatorFeeCents: 0,
  autonomousOperatorFeeCents: null
};
function assertWhole(value, name) {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new MatchingError("BAD_SETTINGS", `${name} must be a non-negative integer`);
  }
}
function assertNullableWhole(value, name) {
  if (value === null) return;
  assertWhole(value, name);
}
function resolveSettings(partial = {}) {
  const settings = { ...DEFAULT_MATCHING_SETTINGS };
  for (const key of Object.keys(partial)) {
    const value = partial[key];
    if (value !== void 0) {
      Object.assign(settings, { [key]: value });
    }
  }
  assertWhole(settings.declineGraceSeconds, "declineGraceSeconds");
  assertNullableWhole(settings.maxSearchEtaSeconds, "maxSearchEtaSeconds");
  assertNullableWhole(settings.maxSearchRadiusMeters, "maxSearchRadiusMeters");
  assertNullableWhole(settings.maxFallbacks, "maxFallbacks");
  assertWhole(settings.riderNoShowWaitSeconds, "riderNoShowWaitSeconds");
  assertWhole(settings.driverNoShowStartSeconds, "driverNoShowStartSeconds");
  assertNullableWhole(settings.driverNoShowSlipSeconds, "driverNoShowSlipSeconds");
  assertWhole(settings.maxLocationAgeSeconds, "maxLocationAgeSeconds");
  assertWhole(settings.standbyWindowSeconds, "standbyWindowSeconds");
  if (!Number.isSafeInteger(settings.cancelsBeforeOffline) || settings.cancelsBeforeOffline < 1) {
    throw new MatchingError("BAD_SETTINGS", "cancelsBeforeOffline must be at least 1");
  }
  if (!Number.isSafeInteger(settings.minimumReviews) || settings.minimumReviews < NEW_USER_REVIEW_COUNT_MIN || settings.minimumReviews > NEW_USER_REVIEW_COUNT_MAX) {
    throw new MatchingError("BAD_SETTINGS", "minimumReviews must be from 1 to 20");
  }
  if (!Number.isSafeInteger(settings.standbyNoticeLimit) || settings.standbyNoticeLimit < 1) {
    throw new MatchingError("BAD_SETTINGS", "standbyNoticeLimit must be at least 1");
  }
  assertWhole(settings.bestMatchCentsPerSecondOfWait, "bestMatchCentsPerSecondOfWait");
  assertWhole(settings.bestMatchCentsPerStarBelowFive, "bestMatchCentsPerStarBelowFive");
  assertWhole(settings.operatorMarginPpm, "operatorMarginPpm");
  assertNullableWhole(settings.offAppCancelFeeCents, "offAppCancelFeeCents");
  assertNullableWhole(settings.perRideFixedCostCapCents, "perRideFixedCostCapCents");
  assertWhole(settings.humanOperatorFeeCents, "humanOperatorFeeCents");
  assertNullableWhole(settings.autonomousOperatorFeeCents, "autonomousOperatorFeeCents");
  if (settings.card) {
    assertWhole(settings.card.ppm, "card.ppm");
    assertWhole(settings.card.fixedCents, "card.fixedCents");
    if (settings.card.ppm >= 1e6) {
      throw new MatchingError("BAD_SETTINGS", "card percentage must be under 100%");
    }
  }
  return settings;
}

// packages/matching/src/fairness.ts
function fairnessKey(requestId, driverId) {
  const text2 = `${requestId}\0${driverId}`;
  let hash = 2166136261;
  for (let i = 0; i < text2.length; i += 1) {
    hash ^= text2.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}
function compareFair(requestId, leftDriverId, rightDriverId) {
  const left = fairnessKey(requestId, leftDriverId);
  const right = fairnessKey(requestId, rightDriverId);
  if (left !== right) return left < right ? -1 : 1;
  if (leftDriverId === rightDriverId) return 0;
  return leftDriverId < rightDriverId ? -1 : 1;
}
function offerScore(offer, mode, settings) {
  if (mode === "cheapest") return offer.totalFareCents;
  if (mode === "fastest_pickup") return offer.pickupSeconds;
  if (mode === "earliest_dropoff") return offer.dropoffSeconds;
  let value = offer.totalFareCents + offer.pickupSeconds * settings.bestMatchCentsPerSecondOfWait;
  if (offer.ratingStatus === "rated" && offer.averageMilliStars !== null) {
    const below = Math.max(0, 5 * MILLI_STARS_SCALE - offer.averageMilliStars);
    const penalty = Number(
      roundDivHalfAway(
        BigInt(below) * BigInt(settings.bestMatchCentsPerStarBelowFive),
        BigInt(MILLI_STARS_SCALE)
      )
    );
    value += penalty;
  }
  return value;
}

// packages/matching/src/request.ts
function whole(value, name) {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new MatchingError("BAD_REQUEST", `${name} must be a non-negative integer`);
  }
}
function copyPoint(point2, name) {
  if (typeof point2?.lat !== "number" || typeof point2.lng !== "number" || !Number.isFinite(point2.lat) || !Number.isFinite(point2.lng)) {
    throw new MatchingError("BAD_REQUEST", `${name} needs a latitude and a longitude`);
  }
  haversineMeters(point2, point2);
  return { lat: point2.lat, lng: point2.lng };
}
function preferenceOf(request) {
  if (request.vehiclePreference) return request.vehiclePreference;
  if (request.excludeAutonomous) return "human";
  return "any";
}
function normalizeRequest(request) {
  const shape = request.shape ?? "direct";
  const returnTo = request.returnTo ?? null;
  if ((shape === "round_wait" || shape === "round_two") && !returnTo) {
    throw new MatchingError("BAD_REQUEST", "a round trip needs a return point");
  }
  const stops = (request.stops ?? []).map((stop, index) => copyPoint(stop, `stop ${index + 1}`));
  const requestedWaitSeconds = request.requestedWaitSeconds ?? 0;
  const stopWaitSeconds = request.stopWaitSeconds ?? 0;
  const minimumSeats = request.minimumSeats ?? 1;
  whole(requestedWaitSeconds, "requestedWaitSeconds");
  whole(stopWaitSeconds, "stopWaitSeconds");
  const scheduledPickupAtMs = request.scheduledPickupAtMs ?? null;
  if (scheduledPickupAtMs !== null && !Number.isSafeInteger(scheduledPickupAtMs)) {
    throw new MatchingError("BAD_REQUEST", "scheduledPickupAtMs must be an integer timestamp");
  }
  whole(minimumSeats, "minimumSeats");
  if (request.maxPickupSeconds !== null && request.maxPickupSeconds !== void 0) {
    whole(request.maxPickupSeconds, "maxPickupSeconds");
  }
  const vehiclePreference = preferenceOf(request);
  return {
    pickup: copyPoint(request.pickup, "pickup"),
    dropoff: copyPoint(request.dropoff, "dropoff"),
    stops,
    shape,
    returnTo: returnTo ? copyPoint(returnTo, "return") : null,
    requestedWaitSeconds,
    stopWaitSeconds,
    minimumSeats,
    maxPickupSeconds: request.maxPickupSeconds ?? null,
    wheelchairAccessibleOnly: request.wheelchairAccessibleOnly ?? false,
    foldingWheelchair: request.foldingWheelchair ?? false,
    pet: request.pet ?? false,
    serviceAnimal: request.serviceAnimal ?? false,
    vehiclePreference,
    excludeAutonomous: vehiclePreference === "human",
    mode: request.mode,
    fallback: request.fallback ?? "return_to_list",
    scheduledPickupAtMs
  };
}

// packages/matching/src/cars.ts
function fleetCarKey(driver) {
  if (driver.vehicleKind !== "autonomous" || driver.vehicle.vehicleKind !== "autonomous") return null;
  const fleetId = driver.vehicle.fleetId ?? driver.fleetId;
  if (!fleetId || !driver.vehicle.vehicleId) return null;
  return `${fleetId}:${driver.vehicle.vehicleId}`;
}
function assignmentKey(driver) {
  const carKey = fleetCarKey(driver);
  if (carKey) return carKey;
  if (driver.vehicleKind === "human" && driver.driverId) return `driver:${driver.driverId}`;
  return null;
}

// packages/matching/src/quote.ts
function wholeLeg(leg) {
  if (!leg) return null;
  if (!Number.isSafeInteger(leg.milliMiles) || leg.milliMiles < 0) return null;
  if (!Number.isSafeInteger(leg.seconds) || leg.seconds < 0) return null;
  return leg;
}
function blankOffer(input) {
  return {
    driverId: input.driver.driverId,
    vehicleId: input.driver.vehicle.vehicleId,
    vehicleKind: input.kind,
    fleetId: input.fleetId,
    make: input.driver.vehicle.make,
    model: input.driver.vehicle.model,
    seats: input.driver.vehicle.seats,
    totalFareCents: input.quote.totalCents + input.petFeeCents,
    petFeeCents: input.petFeeCents,
    cleaningCapCents: input.cleaningCapCents,
    pickupGraceSeconds: input.driver.pickupGraceSeconds,
    pickupSeconds: input.pickupSeconds,
    rideSeconds: input.rideSeconds,
    dropoffSeconds: input.pickupSeconds + input.rideSeconds,
    ratingStatus: "new",
    averageMilliStars: null,
    preselected: false,
    quote: input.quote,
    returnIfBookedLaterCents: input.returnIfBookedLaterCents
  };
}
function linesForKind(lines, settings, kind) {
  const cents = operatorFeeCents(
    { humanCents: settings.humanOperatorFeeCents, autonomousCents: settings.autonomousOperatorFeeCents },
    kind
  );
  const fee = operatorTripFeeLine(cents, kind);
  return fee ? [...lines, fee] : [...lines];
}
function quoteDriver(input) {
  if (!Number.isSafeInteger(input.holdSeconds) || input.holdSeconds < 0) {
    return { ok: false, reason: "unpriceable" };
  }
  try {
    assertPickupGraceSeconds(input.driver.pickupGraceSeconds);
    assertMaxExtraPickupWaitSeconds(input.driver.maxExtraPickupWaitSeconds);
  } catch {
    return { ok: false, reason: "unpriceable" };
  }
  const pickup = wholeLeg(input.routing.route({ from: input.origin, to: input.request.pickup }));
  if (!pickup) return { ok: false, reason: "no_route" };
  const petFeeCents = input.request.pet ? input.driver.petFeeCents : 0;
  if (!Number.isSafeInteger(petFeeCents) || petFeeCents < 0) return { ok: false, reason: "unpriceable" };
  const cleaningCapCents = input.request.pet ? input.driver.cleaningCapCents : null;
  const waitSeconds = input.request.shape === "round_wait" ? input.request.requestedWaitSeconds : input.request.stopWaitSeconds;
  const billedWait = billedStopWaitSeconds(waitSeconds, input.driver.maxStopWaitSeconds);
  const price = (trip) => {
    const quote2 = quoteFare({
      driver: {
        perMileMicrocents: input.driver.perMileMicrocents,
        perMinuteMicrocents: input.driver.perMinuteMicrocents,
        minimumFareCents: input.driver.minimumFareCents
      },
      trip,
      returnChargesPerMinute: input.settings.returnChargesPerMinute,
      operatorLines: linesForKind(input.driver.operatorLines, input.settings, input.kind),
      demandPremiumPpm: input.driver.demandPremiumPpm,
      card: input.settings.card,
      operatorMarginPpm: input.settings.operatorMarginPpm,
      perRideFixedCostCapCents: input.settings.perRideFixedCostCapCents
    });
    assertNoOperatorStopFee(quote2.lines);
    return quote2;
  };
  if (input.request.shape === "direct") {
    const occupied2 = wholeLeg(
      input.routing.route({
        from: input.request.pickup,
        to: input.request.dropoff,
        via: input.request.stops
      })
    );
    if (!occupied2) return { ok: false, reason: "no_route" };
    const target = input.routing.returnTarget?.(input.driver.driverId, input.request.dropoff) ?? null;
    let extraMilli = 0;
    let extraSeconds = 0;
    if (target) {
      if (!Number.isSafeInteger(target.bookingDistanceMilliMiles) || !Number.isSafeInteger(target.dropoffDistanceMilliMiles) || !Number.isSafeInteger(target.extraSeconds)) {
        return { ok: false, reason: "unpriceable" };
      }
      extraMilli = extraDistanceMilli(target.bookingDistanceMilliMiles, target.dropoffDistanceMilliMiles);
      extraSeconds = target.extraSeconds;
    }
    const quote2 = price({
      occupiedMilliMiles: occupied2.milliMiles,
      occupiedSeconds: occupied2.seconds,
      pickupMilliMiles: pickup.milliMiles,
      pickupSeconds: pickup.seconds,
      returnExtraMilliMiles: extraMilli,
      returnExtraSeconds: extraSeconds,
      stopWaitSeconds: billedWait,
      pickupWaitSeconds: 0
    });
    return {
      ok: true,
      offer: blankOffer({
        driver: input.driver,
        kind: input.kind,
        fleetId: input.fleetId,
        quote: quote2,
        petFeeCents,
        cleaningCapCents,
        pickupSeconds: input.holdSeconds + pickup.seconds,
        rideSeconds: occupied2.seconds + billedWait,
        returnIfBookedLaterCents: null
      })
    };
  }
  const returnTo = input.request.returnTo;
  if (!returnTo) throw new MatchingError("BAD_REQUEST", "a round trip needs a return point");
  const outbound = wholeLeg(
    input.routing.route({
      from: input.request.pickup,
      to: input.request.dropoff,
      via: input.request.stops
    })
  );
  const inbound = wholeLeg(input.routing.route({ from: input.request.dropoff, to: returnTo }));
  if (!outbound || !inbound) return { ok: false, reason: "no_route" };
  const later = price({
    occupiedMilliMiles: inbound.milliMiles,
    occupiedSeconds: inbound.seconds,
    pickupMilliMiles: 0,
    pickupSeconds: 0,
    returnExtraMilliMiles: 0,
    returnExtraSeconds: 0,
    stopWaitSeconds: 0,
    pickupWaitSeconds: 0
  });
  if (input.request.shape === "round_two") {
    const quote2 = price({
      occupiedMilliMiles: outbound.milliMiles,
      occupiedSeconds: outbound.seconds,
      pickupMilliMiles: pickup.milliMiles,
      pickupSeconds: pickup.seconds,
      returnExtraMilliMiles: 0,
      returnExtraSeconds: 0,
      stopWaitSeconds: 0,
      pickupWaitSeconds: 0
    });
    return {
      ok: true,
      offer: blankOffer({
        driver: input.driver,
        kind: input.kind,
        fleetId: input.fleetId,
        quote: quote2,
        petFeeCents,
        cleaningCapCents,
        pickupSeconds: input.holdSeconds + pickup.seconds,
        rideSeconds: outbound.seconds,
        returnIfBookedLaterCents: later.totalCents
      })
    };
  }
  const occupied = foldRoute([outbound, inbound]);
  const quote = price({
    occupiedMilliMiles: occupied.milliMiles,
    occupiedSeconds: occupied.seconds,
    pickupMilliMiles: pickup.milliMiles,
    pickupSeconds: pickup.seconds,
    returnExtraMilliMiles: 0,
    returnExtraSeconds: 0,
    stopWaitSeconds: billedWait,
    pickupWaitSeconds: 0
  });
  return {
    ok: true,
    offer: blankOffer({
      driver: input.driver,
      kind: input.kind,
      fleetId: input.fleetId,
      quote,
      petFeeCents,
      cleaningCapCents,
      pickupSeconds: input.holdSeconds + pickup.seconds,
      rideSeconds: occupied.seconds + billedWait,
      returnIfBookedLaterCents: later.totalCents
    })
  };
}

// packages/matching/src/candidates.ts
function effectiveIdentity(driver) {
  if (driver.vehicleKind !== driver.vehicle.vehicleKind) return null;
  if (driver.fleetId && driver.vehicle.fleetId && driver.fleetId !== driver.vehicle.fleetId) return null;
  return {
    kind: driver.vehicle.vehicleKind,
    fleetId: driver.vehicle.fleetId ?? driver.fleetId
  };
}
function acceptsRating(person, minimumMilliStars, includeNew, minimumReviews) {
  const state = ratingState(person, minimumReviews);
  if (state.status === "new") return includeNew;
  if (minimumMilliStars === null) return true;
  return (state.averageMilliStars ?? 0) >= minimumMilliStars;
}
function needsStops(request) {
  if (request.shape === "round_wait") return true;
  if (request.stops.length > 0) return true;
  if (request.shape === "direct" && request.stopWaitSeconds > 0) return true;
  return false;
}
function finalPoint(request) {
  if (request.shape === "round_wait" && request.returnTo) return request.returnTo;
  return request.dropoff;
}
function selectCandidates(input) {
  const rejected = new Set(input.rejectedDriverIds ?? []);
  const excluded = [];
  const priced = [];
  const reviews = input.settings.minimumReviews;
  const drop = (driverId, reason) => {
    excluded.push({ driverId, reason });
  };
  for (const driver of input.drivers) {
    const requote = input.requoteDriverId !== void 0 && input.requoteDriverId === driver.driverId;
    if (driver.operatorId !== input.operatorId) {
      drop(driver.driverId, "other_operator");
      continue;
    }
    if (rejected.has(driver.driverId) && !requote) {
      drop(driver.driverId, "rejected");
      continue;
    }
    if (!requote) {
      if (input.availability === "online" && driver.availability === "standby") {
        drop(driver.driverId, "standby");
        continue;
      }
      if (input.availability === "online" && driver.availability !== "online") {
        drop(driver.driverId, "offline");
        continue;
      }
      if (input.availability === "standby" && driver.availability !== "standby") {
        drop(driver.driverId, "not_standby");
        continue;
      }
    }
    const identity = effectiveIdentity(driver);
    if (!identity) {
      drop(driver.driverId, "inconsistent_vehicle");
      continue;
    }
    if (!driver.vehicle.make || !driver.vehicle.model || !driver.vehicle.vehicleId) {
      drop(driver.driverId, "incomplete_vehicle");
      continue;
    }
    if (input.request.vehiclePreference === "human" && identity.kind === "autonomous") {
      drop(driver.driverId, "autonomous");
      continue;
    }
    if (input.request.vehiclePreference === "autonomous" && identity.kind === "human") {
      drop(driver.driverId, "human");
      continue;
    }
    if (!requote && input.heldCarKeys) {
      const carKey = assignmentKey(driver);
      if (carKey && input.heldCarKeys.has(carKey)) {
        drop(driver.driverId, "booked_elsewhere");
        continue;
      }
    }
    if (input.request.wheelchairAccessibleOnly && !driver.vehicle.wheelchairAccessibleVerified) {
      drop(driver.driverId, "wheelchair");
      continue;
    }
    if (input.request.foldingWheelchair && !driver.vehicle.carriesFoldingWheelchair) {
      drop(driver.driverId, "folding_wheelchair");
      continue;
    }
    if (input.request.pet && !driver.acceptsPets) {
      drop(driver.driverId, "pets");
      continue;
    }
    if (!requote && needsStops(input.request) && !driver.acceptsStops) {
      drop(driver.driverId, "stops");
      continue;
    }
    if (driver.vehicle.seats < input.request.minimumSeats) {
      drop(driver.driverId, "seats");
      continue;
    }
    let riderOk = true;
    let driverOk = true;
    try {
      riderOk = acceptsRating(
        input.rider.rating,
        driver.minimumRiderRatingMilliStars,
        driver.includeNewRiders,
        reviews
      );
      driverOk = acceptsRating(
        driver.rating,
        input.rider.minimumDriverRatingMilliStars,
        input.rider.includeNewDrivers,
        reviews
      );
    } catch (error) {
      if (error instanceof EngineError) {
        drop(driver.driverId, "unpriceable");
        continue;
      }
      throw error;
    }
    if (!riderOk) {
      drop(driver.driverId, "rider_rating");
      continue;
    }
    if (!driverOk) {
      drop(driver.driverId, "driver_rating");
      continue;
    }
    const chainable = !requote && driver.chainedRideId === null && driver.activeRideId !== null && driver.activePhase === "in_trip" && driver.chainingEnabled && driver.chainingRadiusMeters !== null && driver.activeDropoff !== null;
    let origin = driver.location;
    let holdSeconds = 0;
    if (!requote) {
      if (input.availability === "online") {
        if (!driver.location && !chainable) {
          drop(driver.driverId, "missing_location");
          continue;
        }
        if (driver.location && !chainable) {
          const age = input.nowMs - driver.location.observedAtMs;
          if (age > input.settings.maxLocationAgeSeconds * 1e3) {
            drop(driver.driverId, "stale_location");
            continue;
          }
        }
      } else if (!driver.location) {
        drop(driver.driverId, "missing_location");
        continue;
      }
      const held = driver.activeRideId !== null || driver.chainedRideId !== null;
      if (held) {
        const canChain = driver.chainedRideId === null && driver.activeRideId !== null && driver.activePhase === "in_trip" && driver.chainingEnabled && driver.chainingRadiusMeters !== null && driver.activeDropoff !== null;
        if (!canChain || !driver.activeDropoff || driver.chainingRadiusMeters === null) {
          drop(driver.driverId, "busy");
          continue;
        }
        const meters = haversineMeters(driver.activeDropoff, input.request.pickup);
        if (meters > driver.chainingRadiusMeters) {
          drop(driver.driverId, "outside_chain_radius");
          continue;
        }
        origin = { lat: driver.activeDropoff.lat, lng: driver.activeDropoff.lng, observedAtMs: input.nowMs };
        holdSeconds = driver.activeRemainingSeconds;
      }
      if (!origin) {
        drop(driver.driverId, "missing_location");
        continue;
      }
      if (input.settings.maxSearchRadiusMeters !== null) {
        const meters = haversineMeters(origin, input.request.pickup);
        if (meters > input.settings.maxSearchRadiusMeters) {
          drop(driver.driverId, "outside_radius");
          continue;
        }
      }
    } else if (!origin) {
      origin = { lat: input.request.pickup.lat, lng: input.request.pickup.lng, observedAtMs: input.nowMs };
    }
    if (!origin) {
      drop(driver.driverId, "missing_location");
      continue;
    }
    let outcome;
    try {
      outcome = quoteDriver({
        driver,
        kind: identity.kind,
        fleetId: identity.fleetId,
        request: input.request,
        settings: input.settings,
        routing: input.routing,
        origin,
        holdSeconds
      });
    } catch (error) {
      if (error instanceof EngineError && error.code === "STOP_FEE") throw error;
      if (error instanceof EngineError) {
        drop(driver.driverId, "unpriceable");
        continue;
      }
      throw error;
    }
    if (!outcome.ok) {
      drop(driver.driverId, outcome.reason);
      continue;
    }
    const offer = outcome.offer;
    if (!requote && input.settings.maxSearchEtaSeconds !== null && offer.pickupSeconds > input.settings.maxSearchEtaSeconds) {
      drop(driver.driverId, "eta");
      continue;
    }
    if (!requote && input.request.maxPickupSeconds !== null && offer.pickupSeconds > input.request.maxPickupSeconds) {
      drop(driver.driverId, "eta");
      continue;
    }
    if (!requote && driver.clockOffAtMs !== null) {
      const home = input.routing.secondsFromDropoffToHome?.(driver.driverId, finalPoint(input.request));
      if (home === null || home === void 0) {
        drop(driver.driverId, "clock_off");
        continue;
      }
      if (!Number.isSafeInteger(home) || home < 0) {
        drop(driver.driverId, "unpriceable");
        continue;
      }
      const doneAt = input.nowMs + (offer.dropoffSeconds + home) * 1e3;
      if (doneAt > driver.clockOffAtMs) {
        drop(driver.driverId, "clock_off");
        continue;
      }
    }
    priced.push({ driver, offer });
  }
  if (priced.length === 0) return { offers: [], excluded };
  let matched;
  try {
    matched = matchDrivers({
      mode: input.request.mode,
      candidates: priced.map((row) => ({
        driverId: row.driver.driverId,
        vehicle: {
          make: row.driver.vehicle.make,
          model: row.driver.vehicle.model,
          seats: row.driver.vehicle.seats
        },
        pickupSeconds: row.offer.pickupSeconds,
        dropoffSeconds: row.offer.dropoffSeconds,
        totalFareCents: row.offer.totalFareCents,
        rating: row.driver.rating,
        acceptsStops: true
      })),
      rider: input.rider.rating,
      minimumSeats: 0,
      maxPickupSeconds: null,
      minimumDriverRatingMilliStars: null,
      includeNewDrivers: true,
      minimumRiderRatingMilliStars: null,
      includeNewRiders: true,
      minimumReviews: reviews,
      bestMatchCentsPerSecondOfWait: input.settings.bestMatchCentsPerSecondOfWait,
      bestMatchCentsPerStarBelowFive: input.settings.bestMatchCentsPerStarBelowFive,
      requiresStops: false
    });
  } catch (error) {
    if (error instanceof EngineError) {
      for (const row of priced) drop(row.driver.driverId, "unpriceable");
      return { offers: [], excluded };
    }
    throw error;
  }
  const listed = new Map(matched.options.map((option) => [option.driverId, option]));
  const rows = [];
  for (const row of priced) {
    const option = listed.get(row.driver.driverId);
    if (!option) {
      drop(row.driver.driverId, "filtered");
      continue;
    }
    const offer = {
      ...row.offer,
      ratingStatus: option.ratingStatus,
      averageMilliStars: option.averageMilliStars,
      preselected: false
    };
    rows.push({ offer, score: offerScore(offer, input.request.mode, input.settings) });
  }
  rows.sort((left, right) => {
    if (left.score !== right.score) return left.score - right.score;
    return compareFair(input.requestId, left.offer.driverId, right.offer.driverId);
  });
  const offers = rows.map((row, index) => ({ ...row.offer, preselected: index === 0 }));
  return { offers, excluded };
}

// supabase/functions/rides/routing.ts
function trim(value) {
  return (value ?? "").trim().replace(/\/$/, "");
}
function routingConfig(runtime, approximate = false) {
  const providerRaw = trim(runtime.env("ROUTING_PROVIDER")) || "valhalla";
  if (providerRaw !== "valhalla" && providerRaw !== "osrm") {
    throw new Error(`Routing provider "${providerRaw}" is not valhalla or osrm.`);
  }
  const baseUrl = providerRaw === "valhalla" ? trim(runtime.env("VALHALLA_URL")) : trim(runtime.env("OSRM_URL"));
  if (!baseUrl) {
    if (approximate) return { provider: "approximate", baseUrl: "" };
    throw new Error(
      providerRaw === "valhalla" ? "Routing is not configured. Set VALHALLA_URL for the Valhalla provider." : "Routing is not configured. Set OSRM_URL for the OSRM provider."
    );
  }
  return { provider: providerRaw, baseUrl };
}
function decodePolyline(encoded, precision = 6) {
  const factor = 10 ** precision;
  const points = [];
  let index = 0;
  let lat = 0;
  let lng = 0;
  while (index < encoded.length) {
    const deltaLat = readDelta(encoded);
    const deltaLng = readDelta(encoded);
    lat += deltaLat.value;
    lng += deltaLng.value;
    index = deltaLng.index;
    points.push({ lat: lat / factor, lng: lng / factor });
  }
  return points;
  function readDelta(text2) {
    let result = 0;
    let shift = 0;
    let byte = 0;
    do {
      if (index >= text2.length) throw new Error("Route polyline ended early.");
      byte = text2.charCodeAt(index) - 63;
      index += 1;
      result |= (byte & 31) << shift;
      shift += 5;
    } while (byte >= 32);
    const value = result & 1 ? ~(result >> 1) : result >> 1;
    return { value, index };
  }
}
function haversineMeters3(from, to) {
  const toRad = (degrees) => degrees * Math.PI / 180;
  const dLat = toRad(to.lat - from.lat);
  const dLng = toRad(to.lng - from.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(from.lat)) * Math.cos(toRad(to.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371e3 * Math.asin(Math.min(1, Math.sqrt(h)));
}
function approximateLeg(from, to) {
  const meters = haversineMeters3(from, to);
  return {
    milliMiles: metersToMilliMiles(Math.round(meters)),
    seconds: Math.max(60, Math.round(meters / 11)),
    polyline: [from, to]
  };
}
function keyOf(from, to) {
  return `${from.lat},${from.lng}->${to.lat},${to.lng}`;
}
async function osrmLeg(runtime, baseUrl, from, to) {
  const path = `${baseUrl}/route/v1/driving/${from.lng},${from.lat};${to.lng},${to.lat}?overview=full&geometries=geojson`;
  const response = await runtime.fetch(path, {
    headers: { "user-agent": "OpenRideshare/1.0 (https://github.com/dustonstafford/open-rideshare)" }
  });
  if (!response.ok) throw new Error(`OSRM returned HTTP ${response.status}.`);
  const body = await response.json();
  if (body.code !== "Ok" || !body.routes?.[0]) throw new Error("OSRM returned no route.");
  const route = body.routes[0];
  const meters = route.distance;
  const seconds = route.duration;
  if (typeof meters !== "number" || typeof seconds !== "number") throw new Error("OSRM returned an unreadable route.");
  const polyline = (route.geometry?.coordinates ?? []).map(([lng, lat]) => ({ lat, lng }));
  if (polyline.length < 2) throw new Error("OSRM returned no route line.");
  return {
    milliMiles: metersToMilliMiles(Math.round(meters)),
    seconds: Math.round(seconds),
    polyline
  };
}
async function valhallaLeg(runtime, baseUrl, from, to) {
  const response = await runtime.fetch(`${baseUrl}/route`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "user-agent": "OpenRideshare/1.0 (https://github.com/dustonstafford/open-rideshare)",
      "x-client-id": "open-rideshare"
    },
    body: JSON.stringify({
      locations: [
        { lat: from.lat, lon: from.lng },
        { lat: to.lat, lon: to.lng }
      ],
      costing: "auto",
      units: "kilometers",
      shape_format: "polyline6"
    })
  });
  if (!response.ok) throw new Error(`Valhalla returned HTTP ${response.status}.`);
  const body = await response.json();
  const length = body.trip?.summary?.length;
  const seconds = body.trip?.summary?.time;
  if (typeof length !== "number" || typeof seconds !== "number") throw new Error("Valhalla returned no trip.");
  const shape = body.trip?.legs?.[0]?.shape;
  if (typeof shape !== "string" || shape.length === 0) throw new Error("Valhalla returned no route line.");
  const polyline = decodePolyline(shape);
  if (polyline.length < 2) throw new Error("Valhalla returned no route line.");
  return {
    milliMiles: metersToMilliMiles(Math.round(length * 1e3)),
    seconds: Math.round(seconds),
    polyline
  };
}
async function prefetchRouting(runtime, pairs, approximate = false) {
  const config = routingConfig(runtime, approximate);
  const legs = /* @__PURE__ */ new Map();
  for (const pair of pairs) {
    const key = keyOf(pair.from, pair.to);
    if (legs.has(key)) continue;
    const leg = config.provider === "approximate" ? approximateLeg(pair.from, pair.to) : config.provider === "osrm" ? await osrmLeg(runtime, config.baseUrl, pair.from, pair.to) : await valhallaLeg(runtime, config.baseUrl, pair.from, pair.to);
    legs.set(key, leg);
  }
  return {
    legs,
    routing: {
      route(query) {
        const hit = legs.get(keyOf(query.from, query.to));
        return hit ? { milliMiles: hit.milliMiles, seconds: hit.seconds } : null;
      }
    },
    approximate: config.provider === "approximate"
  };
}

// supabase/functions/rides/handler.ts
var cors = {
  "access-control-allow-origin": "*",
  "access-control-allow-headers": "authorization, content-type, apikey, x-client-info",
  "cache-control": "no-store"
};
var UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
var LABEL_MAX = 120;
function json(status, payload) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { ...cors, "content-type": "application/json" }
  });
}
function requiredEnv(runtime, name) {
  const value = runtime.env(name) ?? "";
  if (!value) throw new Error(`${name} is not set`);
  return value;
}
function text(value, label) {
  if (typeof value !== "string" || value.trim() === "") throw new Error(`${label} is required`);
  return value.trim();
}
function uuid(value, label) {
  const parsed = text(value, label);
  if (!UUID.test(parsed)) throw new Error(`${label} is invalid`);
  return parsed;
}
function num(value, label) {
  const parsed = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(parsed)) throw new Error(`${label} is required`);
  return parsed;
}
function coord(value, label, min, max) {
  const parsed = num(value, label);
  if (parsed < min || parsed > max) throw new Error(`${label} is out of range`);
  return parsed;
}
function labelText(value, fallback) {
  const raw = typeof value === "string" && value.trim() ? value.trim() : fallback;
  return raw.slice(0, LABEL_MAX);
}
function point(value, label) {
  if (!value || typeof value !== "object") throw new Error(`${label} is required`);
  const row = value;
  return {
    lat: coord(row.lat, `${label} latitude`, -90, 90),
    lng: coord(row.lng, `${label} longitude`, -180, 180),
    name: labelText(
      typeof row.name === "string" && row.name.trim() === "Current location" && typeof row.subtitle === "string" && row.subtitle.trim() ? row.subtitle : row.name,
      label
    ),
    subtitle: typeof row.subtitle === "string" ? row.subtitle.slice(0, LABEL_MAX) : ""
  };
}
function haversineMeters4(from, to) {
  const toRad = (degrees) => degrees * Math.PI / 180;
  const dLat = toRad(to.lat - from.lat);
  const dLng = toRad(to.lng - from.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(from.lat)) * Math.cos(toRad(to.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * 6371e3 * Math.asin(Math.min(1, Math.sqrt(h)));
}
async function rest(runtime, path, init) {
  const url = requiredEnv(runtime, "SUPABASE_URL");
  const anon = requiredEnv(runtime, "SUPABASE_ANON_KEY");
  const service = requiredEnv(runtime, "SUPABASE_SERVICE_ROLE_KEY");
  const headers = new Headers(init.headers);
  headers.set("apikey", init.service ? service : anon);
  headers.set("authorization", `Bearer ${init.service ? service : init.token}`);
  if (init.body && !headers.has("content-type")) headers.set("content-type", "application/json");
  const response = await runtime.fetch(`${url}${path}`, { ...init, headers });
  const raw = await response.text();
  const body = raw ? JSON.parse(raw) : null;
  if (!response.ok) {
    const message = body && typeof body === "object" && "message" in body ? String(body.message) : body && typeof body === "object" && "error" in body ? String(body.error) : `request failed (${response.status})`;
    throw new Error(message);
  }
  return body;
}
async function rpc(runtime, name, args, token, service = false) {
  return rest(runtime, `/rest/v1/rpc/${name}`, {
    method: "POST",
    token,
    service,
    body: JSON.stringify(args),
    headers: { prefer: "return=representation" }
  });
}
async function select(runtime, path) {
  const body = await rest(runtime, path, { method: "GET", token: "", service: true });
  return Array.isArray(body) ? body : [];
}
async function requireUser(runtime, req) {
  const header = req.headers.get("authorization") ?? "";
  const token = header.toLowerCase().startsWith("bearer ") ? header.slice(7).trim() : "";
  if (!token) throw new Error("sign in required");
  const user = await rest(runtime, "/auth/v1/user", { method: "GET", token });
  if (!user?.id) throw new Error("sign in required");
  const role = user.app_metadata?.app_role === "driver" ? "driver" : user.app_metadata?.app_role === "pending_driver" ? "pending_driver" : "rider";
  return { id: user.id, role, token };
}
function isoAfter(now, seconds) {
  return new Date(now.getTime() + seconds * 1e3).toISOString();
}
function receiptLines(lines) {
  const driverLines = lines.filter((line) => line.side === "driver" && line.cents > 0).map((line) => ({ id: line.id, label: line.label, amountCents: line.cents }));
  for (const discount of lines.filter((line) => line.side === "discount")) {
    const released = Math.max(0, -discount.cents);
    if (discount.id !== "return-hold-released") {
      throw new Error("settled receipt has a discount that is not a return release");
    }
    const returnLine = driverLines.find((line) => line.id === "driver-return");
    if (!returnLine) throw new Error("return release has no return line");
    returnLine.amountCents = Math.max(0, returnLine.amountCents - released);
  }
  const operatorLines = lines.filter((line) => (line.side === "operator" || line.side === "processor") && line.cents > 0).map((line) => ({
    label: line.label,
    amountCents: line.cents,
    ...line.costType ? { costType: line.costType } : {}
  }));
  return {
    driverLines: driverLines.filter((line) => line.amountCents > 0).map(({ label, amountCents }) => ({ label, amountCents })),
    operatorLines
  };
}
async function loadSettings(runtime) {
  const fees = await select(runtime, "/rest/v1/operator_fee_disclosure?select=human_trip_fee_cents,autonomous_trip_fee_cents,margin_ppm&limit=1");
  const fee = fees[0] ?? {};
  const ride = await rpc(runtime, "ride_settings", {}, "", true);
  return {
    matching: resolveSettings({
      humanOperatorFeeCents: Number(fee.human_trip_fee_cents ?? 0),
      autonomousOperatorFeeCents: fee.autonomous_trip_fee_cents === null || fee.autonomous_trip_fee_cents === void 0 ? null : Number(fee.autonomous_trip_fee_cents),
      operatorMarginPpm: Number(fee.margin_ppm ?? 0),
      declineGraceSeconds: Number(ride.decline_grace_seconds ?? 45)
    }),
    ride
  };
}
async function loadOnlineDrivers(runtime, nowMs, pilot) {
  const presence = await rpc(runtime, "matching_online_driver_presence", {}, "", true);
  const ids = presence.map((row) => row.driver_user_id).filter((id) => UUID.test(id));
  if (ids.length === 0) return { drivers: [], names: /* @__PURE__ */ new Map() };
  const filter = `in.(${ids.join(",")})`;
  const [profiles, rates, vehicles, locks, approvals] = await Promise.all([
    select(runtime, `/rest/v1/driver_profiles?user_id=${filter}&select=user_id,first_name,accepts_pets,pet_fee_cents,pet_cleaning_cap_cents,accepts_stops,max_stop_wait_minutes,minimum_rider_rating_milli,include_new_riders,rating_milli,review_count`),
    select(runtime, `/rest/v1/driver_rates?user_id=${filter}&select=user_id,per_mile_microcents,per_minute_microcents,minimum_fare_cents,pickup_grace_minutes,max_extra_pickup_wait_minutes`),
    select(runtime, `/rest/v1/vehicles?driver_user_id=${filter}&select=driver_user_id,make,model,seats,wheelchair_accessible,wav_verified,carries_folding_wheelchair`),
    select(runtime, `/rest/v1/driver_assignment_locks?driver_user_id=${filter}&select=driver_user_id,trip_id`),
    select(runtime, `/rest/v1/driver_approvals?driver_user_id=${filter}&status=eq.approved&select=driver_user_id`)
  ]);
  const profileBy = new Map(profiles.map((row) => [String(row.user_id), row]));
  const rateBy = new Map(rates.map((row) => [String(row.user_id), row]));
  const vehicleBy = new Map(vehicles.map((row) => [String(row.driver_user_id), row]));
  const busy = new Set(locks.map((row) => String(row.driver_user_id)));
  const approved = new Set(approvals.map((row) => String(row.driver_user_id)));
  const names = /* @__PURE__ */ new Map();
  const drivers = [];
  for (const fix of presence) {
    if (!approved.has(fix.driver_user_id)) continue;
    const profile = profileBy.get(fix.driver_user_id);
    const rate = rateBy.get(fix.driver_user_id);
    const vehicle = vehicleBy.get(fix.driver_user_id);
    if (!profile || !rate || !vehicle) continue;
    const seats = Number(vehicle.seats);
    if (!Number.isInteger(seats) || seats < 1) continue;
    const reviewCount = Number(profile.review_count ?? 0);
    const ratingMilli = profile.rating_milli === null || profile.rating_milli === void 0 ? null : Number(profile.rating_milli);
    const firstName = String(profile.first_name ?? "Driver");
    names.set(fix.driver_user_id, {
      firstName,
      rating: ratingMilli === null ? 0 : ratingMilli / 1e3,
      reviewCount,
      wheelchairAccessible: vehicle.wheelchair_accessible === true,
      wavVerified: vehicle.wav_verified === true,
      carriesFoldingWheelchair: vehicle.carries_folding_wheelchair === true
    });
    const observed = Date.parse(fix.updated_at) || nowMs;
    drivers.push({
      driverId: fix.driver_user_id,
      operatorId: "open-rideshare",
      vehicleKind: "human",
      fleetId: null,
      vehicle: {
        vehicleId: fix.driver_user_id,
        vehicleKind: "human",
        fleetId: null,
        make: String(vehicle.make ?? ""),
        model: String(vehicle.model ?? ""),
        seats,
        wheelchairAccessibleVerified: vehicle.wav_verified === true,
        carriesFoldingWheelchair: vehicle.carries_folding_wheelchair === true
      },
      perMileMicrocents: Number(rate.per_mile_microcents),
      perMinuteMicrocents: Number(rate.per_minute_microcents),
      minimumFareCents: rate.minimum_fare_cents === null || rate.minimum_fare_cents === void 0 ? null : Number(rate.minimum_fare_cents),
      petFeeCents: Number(profile.pet_fee_cents ?? 0),
      acceptsPets: profile.accepts_pets === true,
      cleaningCapCents: profile.pet_cleaning_cap_cents === null || profile.pet_cleaning_cap_cents === void 0 ? null : Number(profile.pet_cleaning_cap_cents),
      acceptsStops: profile.accepts_stops === true,
      maxStopWaitSeconds: profile.max_stop_wait_minutes === null || profile.max_stop_wait_minutes === void 0 ? null : Number(profile.max_stop_wait_minutes) * 60,
      pickupGraceSeconds: Number(rate.pickup_grace_minutes ?? 2) * 60,
      maxExtraPickupWaitSeconds: Number(rate.max_extra_pickup_wait_minutes ?? 10) * 60,
      rating: { reviewCount, averageMilliStars: ratingMilli },
      minimumRiderRatingMilliStars: profile.minimum_rider_rating_milli === null || profile.minimum_rider_rating_milli === void 0 ? null : Number(profile.minimum_rider_rating_milli),
      includeNewRiders: profile.include_new_riders !== false,
      availability: "online",
      location: {
        lat: Number(fix.latitude),
        lng: Number(fix.longitude),
        observedAtMs: pilot ? nowMs : observed
      },
      clockOffAtMs: null,
      chainingEnabled: false,
      chainingRadiusMeters: null,
      cancelsInARow: 0,
      operatorLines: [],
      demandPremiumPpm: 0,
      activeRideId: busy.has(fix.driver_user_id) ? "held" : null,
      activePhase: busy.has(fix.driver_user_id) ? "accepted" : null,
      activeDropoff: null,
      activeRemainingSeconds: 0,
      chainedRideId: null
    });
  }
  return { drivers, names };
}
function publicOption(offer, quoteId, meta, now) {
  const operatorFeeCents2 = offer.quote.lines.filter((line) => line.side === "operator" || line.side === "processor").reduce((sum, line) => sum + line.cents, 0);
  return {
    id: quoteId,
    totalCents: offer.totalFareCents,
    firstName: meta.firstName,
    make: offer.make,
    model: offer.model,
    seats: offer.seats,
    rating: meta.rating,
    reviewCount: meta.reviewCount,
    minutesUntilPickup: Math.max(1, Math.round(offer.pickupSeconds / 60)),
    pickupAt: isoAfter(now, offer.pickupSeconds),
    rideMinutes: Math.max(1, Math.round(offer.rideSeconds / 60)),
    dropoffAt: isoAfter(now, offer.dropoffSeconds),
    pickupGraceMinutes: Math.round(offer.pickupGraceSeconds / 60),
    // Operator check results are not stored yet. The list does not invent a pass.
    operatorChecks: { backgroundCheckOnFile: false, vehicleInspectionOnFile: false },
    operatorFeeCents: operatorFeeCents2,
    driverShareCents: offer.totalFareCents - operatorFeeCents2,
    vehicleKind: offer.vehicleKind,
    wheelchairAccessible: meta.wheelchairAccessible,
    wavVerified: meta.wavVerified,
    carriesFoldingWheelchair: meta.carriesFoldingWheelchair,
    preselected: offer.preselected
  };
}
function quoteFilters(body) {
  const filters = body.filters && typeof body.filters === "object" ? body.filters : {};
  const mode = filters.mode === "quickest" || filters.mode === "best" || filters.mode === "cheapest" ? filters.mode : "best";
  const preference = filters.vehiclePreference === "human" || filters.vehiclePreference === "autonomous" ? filters.vehiclePreference : "any";
  const minRating = filters.minRating === null || filters.minRating === void 0 ? null : num(filters.minRating, "minimum rating");
  const stops = Array.isArray(body.stops) ? body.stops.map((stop, index) => point(stop, `stop ${index + 1}`)) : [];
  return {
    mode,
    minRating,
    minSeats: filters.minSeats === void 0 ? 1 : Math.max(1, Math.round(num(filters.minSeats, "seats"))),
    includeNewDrivers: filters.includeNewDrivers !== false,
    maxPickupMinutes: filters.maxPickupMinutes === void 0 ? 15 : Math.max(1, Math.round(num(filters.maxPickupMinutes, "maximum wait"))),
    wheelchairAccessibleOnly: filters.wheelchairAccessibleOnly === true,
    vehiclePreference: preference,
    reviewsBeforeRated: filters.reviewsBeforeRated === void 0 ? 5 : Math.max(1, Math.round(num(filters.reviewsBeforeRated, "reviews"))),
    pet: body.pet === true,
    stops
  };
}
function sortOptions(options, mode) {
  const fareScale = Math.max(...options.map((option) => option.totalCents), 1);
  const waitScale = Math.max(...options.map((option) => option.minutesUntilPickup), 1);
  return [...options].sort((left, right) => {
    if (mode === "cheapest") return left.totalCents - right.totalCents || left.minutesUntilPickup - right.minutesUntilPickup;
    if (mode === "quickest") return left.minutesUntilPickup - right.minutesUntilPickup || left.totalCents - right.totalCents;
    const leftScore = left.totalCents / fareScale + left.minutesUntilPickup / waitScale;
    const rightScore = right.totalCents / fareScale + right.minutesUntilPickup / waitScale;
    return leftScore - rightScore || left.totalCents - right.totalCents;
  });
}
async function quoteRequest(runtime, user, body) {
  if (user.role !== "rider") throw new Error("only a rider can request quotes");
  await rpc(runtime, "claim_ride_quote_slot", {}, user.token);
  const pickup = point(body.pickup, "pickup");
  const dropoff = point(body.dropoff, "dropoff");
  const filters = quoteFilters(body);
  const now = runtime.now?.() ?? /* @__PURE__ */ new Date();
  const { matching, ride } = await loadSettings(runtime);
  const approximate = ride.pilot_mode === true && ride.approximate_pilot_routing === true;
  if (!approximate) routingConfig(runtime);
  const loaded = await loadOnlineDrivers(runtime, now.getTime(), ride.pilot_mode === true);
  const nearestLimit = Math.max(1, Number(ride.quote_nearest_drivers ?? 8));
  const drivers = [...loaded.drivers].sort((left, right) => {
    const leftFix = left.location;
    const rightFix = right.location;
    if (!leftFix || !rightFix) return 0;
    return haversineMeters4(leftFix, pickup) - haversineMeters4(rightFix, pickup);
  }).slice(0, nearestLimit);
  const stopPairs = filters.stops.flatMap((stop, index) => {
    const from = index === 0 ? pickup : filters.stops[index - 1];
    return from ? [{ from, to: stop }] : [];
  });
  const lastStop = filters.stops[filters.stops.length - 1];
  const pairs = [
    { from: pickup, to: dropoff },
    ...stopPairs,
    ...lastStop ? [{ from: lastStop, to: dropoff }] : [],
    ...drivers.flatMap(
      (driver) => driver.location ? [{ from: { lat: driver.location.lat, lng: driver.location.lng }, to: pickup }] : []
    )
  ];
  const { routing, legs, approximate: usedApproximate } = await prefetchRouting(runtime, pairs, approximate);
  const requestId = crypto.randomUUID();
  const request = normalizeRequest({
    pickup: { lat: pickup.lat, lng: pickup.lng },
    dropoff: { lat: dropoff.lat, lng: dropoff.lng },
    stops: filters.stops,
    minimumSeats: filters.minSeats,
    maxPickupSeconds: filters.maxPickupMinutes * 60,
    wheelchairAccessibleOnly: filters.wheelchairAccessibleOnly,
    pet: filters.pet,
    vehiclePreference: filters.vehiclePreference,
    mode: filters.mode
  });
  const selected = selectCandidates({
    drivers,
    rider: {
      riderId: user.id,
      rating: { reviewCount: 0, averageMilliStars: null },
      minimumDriverRatingMilliStars: filters.minRating === null ? null : Math.round(filters.minRating * 1e3),
      includeNewDrivers: filters.includeNewDrivers
    },
    request,
    requestId,
    operatorId: "open-rideshare",
    nowMs: now.getTime(),
    settings: { ...matching, minimumReviews: filters.reviewsBeforeRated },
    routing,
    availability: "online"
  });
  const occupied = legs.get(`${pickup.lat},${pickup.lng}->${dropoff.lat},${dropoff.lng}`);
  const hops = [pickup, ...filters.stops, dropoff];
  const drawn = [];
  for (let index = 1; index < hops.length; index += 1) {
    const from = hops[index - 1];
    const to = hops[index];
    if (!from || !to) continue;
    const piece = legs.get(`${from.lat},${from.lng}->${to.lat},${to.lng}`)?.polyline ?? [];
    drawn.push(...index === 1 ? piece : piece.slice(1));
  }
  const routeLine = drawn.length >= 2 ? drawn : occupied?.polyline ?? [];
  if (!usedApproximate && routeLine.length < 2) {
    throw new Error("The road route could not be drawn. Try again.");
  }
  const rows = selected.offers.map((offer) => {
    const id = crypto.randomUUID();
    const meta = loaded.names.get(offer.driverId) ?? {
      firstName: "Driver",
      rating: 0,
      reviewCount: 0,
      wheelchairAccessible: false,
      wavVerified: false,
      carriesFoldingWheelchair: false
    };
    const option = publicOption(offer, id, meta, now);
    return {
      option,
      driverId: offer.driverId,
      store: {
        id,
        request_id: requestId,
        rider_user_id: user.id,
        driver_user_id: offer.driverId,
        pickup_label: pickup.name,
        dropoff_label: dropoff.name,
        pickup_lat: pickup.lat,
        pickup_lng: pickup.lng,
        dropoff_lat: dropoff.lat,
        dropoff_lng: dropoff.lng,
        total_cents: offer.totalFareCents,
        operator_fee_cents: option.operatorFeeCents,
        driver_share_cents: option.driverShareCents,
        make: offer.make,
        model: offer.model,
        seats: offer.seats,
        first_name: meta.firstName,
        rating: meta.rating,
        review_count: meta.reviewCount,
        pickup_seconds: offer.pickupSeconds,
        ride_seconds: offer.rideSeconds,
        pickup_grace_minutes: option.pickupGraceMinutes,
        locked_quote: offer.quote,
        route_polyline: occupied?.polyline ?? [],
        request_filters: filters
      }
    };
  });
  const options = sortOptions(rows.map((row) => row.option), filters.mode);
  if (rows.length > 0) {
    await rpc(runtime, "store_ride_quotes", { p_quotes: rows.map((row) => row.store) }, "", true);
  }
  return {
    askedCount: drivers.length,
    options,
    requestId,
    approximateRouting: usedApproximate,
    route: routeLine,
    driversByQuote: Object.fromEntries(rows.map((row) => [row.option.id, row.driverId]))
  };
}
async function recheckQuote(runtime, user, body) {
  const quoteId = uuid(body.quoteId, "quote id");
  const quotes = await select(
    runtime,
    `/rest/v1/ride_quotes?id=eq.${quoteId}&rider_user_id=eq.${user.id}&select=*`
  );
  const quote = quotes[0];
  if (!quote || quote.consumed_at) throw new Error("that ride is no longer available");
  const storedFilters = quote.request_filters && typeof quote.request_filters === "object" ? quote.request_filters : {};
  const again = await quoteRequest(runtime, user, {
    pickup: { lat: quote.pickup_lat, lng: quote.pickup_lng, name: quote.pickup_label },
    dropoff: { lat: quote.dropoff_lat, lng: quote.dropoff_lng, name: quote.dropoff_label },
    filters: storedFilters,
    pet: storedFilters.pet === true,
    stops: storedFilters.stops
  });
  const driverId = String(quote.driver_user_id ?? "");
  const matchId = Object.entries(again.driversByQuote).find(([, id]) => id === driverId)?.[0];
  const match = again.options.find((option) => option.id === matchId);
  if (!match) throw new Error("that driver is no longer available");
  return { changed: match.totalCents !== Number(quote.total_cents), option: match, approximateRouting: again.approximateRouting };
}
function ownedPhotoPath(path, driverId) {
  if (typeof path !== "string") return "";
  const clean = path.trim().replace(/^\/+/, "");
  if (!clean.startsWith(`${driverId}/`) || clean.includes("..")) return "";
  return clean;
}
async function signedPhoto(runtime, path) {
  if (typeof path !== "string" || path.trim() === "") return "";
  const clean = path.trim().replace(/^\/+/, "");
  if (clean.includes("..") || clean.length > 240) return "";
  try {
    const signed = await rest(runtime, `/storage/v1/object/sign/match-photos/${clean}`, {
      method: "POST",
      token: "",
      service: true,
      body: JSON.stringify({ expiresIn: 120 })
    });
    const relative = signed.signedURL ?? signed.signedUrl ?? "";
    if (!relative) return "";
    if (relative.startsWith("http")) return relative;
    return `${requiredEnv(runtime, "SUPABASE_URL")}/storage/v1${relative.startsWith("/") ? "" : "/"}${relative}`;
  } catch {
    return "";
  }
}
function tripPayload(trip, driver, live, photos) {
  const status = String(trip.status ?? "");
  const leg = status === "in_trip" ? "on-trip" : "to-pickup";
  const shareDriver = leg === "to-pickup" && live;
  const pointOrNull = shareDriver ? { lat: Number(live.latitude), lng: Number(live.longitude) } : null;
  return {
    id: trip.id,
    status,
    option: {
      id: trip.quote_id,
      totalCents: trip.quoted_total_cents,
      firstName: driver?.first_name ?? "",
      make: driver?.make ?? "",
      model: driver?.model ?? "",
      seats: driver?.seats ?? null,
      rating: 0,
      reviewCount: 0,
      minutesUntilPickup: Math.max(1, Math.round(Number(trip.pickup_seconds ?? 0) / 60)),
      pickupAt: isoAfter(/* @__PURE__ */ new Date(), Number(trip.pickup_seconds ?? 0)),
      rideMinutes: Math.max(1, Math.round(Number(trip.ride_seconds ?? 0) / 60)),
      dropoffAt: isoAfter(/* @__PURE__ */ new Date(), Number(trip.pickup_seconds ?? 0) + Number(trip.ride_seconds ?? 0)),
      pickupGraceMinutes: 2,
      operatorChecks: { backgroundCheckOnFile: false, vehicleInspectionOnFile: false },
      operatorFeeCents: trip.operator_fee_cents,
      driverShareCents: trip.driver_share_cents
    },
    plate: driver?.plate ?? "",
    driverPhotoUrl: photos.driver,
    vehiclePhotoUrl: photos.vehicle,
    driverPhotoPath: driver?.driver_photo_path ?? "",
    vehiclePhotoPath: driver?.vehicle_photo_path ?? "",
    firstName: driver?.first_name ?? "",
    riderFirstName: trip.rider_first_name ?? "",
    make: driver?.make ?? "",
    model: driver?.model ?? "",
    color: driver?.color ?? "",
    leg,
    driver: pointOrNull,
    driverStart: pointOrNull,
    pickupPoint: { lat: Number(trip.pickup_lat), lng: Number(trip.pickup_lng) },
    dropoffPoint: { lat: Number(trip.dropoff_lat), lng: Number(trip.dropoff_lng) },
    pickupLabel: trip.pickup_label,
    dropoffLabel: trip.dropoff_label,
    quotedTotalCents: trip.quoted_total_cents,
    route: trip.route_polyline ?? []
  };
}
async function readTrip(runtime, user, tripId) {
  const trip = await rpc(runtime, "read_active_trip", {}, user.token);
  if (!trip || !trip.id) return null;
  if (tripId && trip.id !== tripId) return null;
  let driver = null;
  if (user.role === "rider") {
    const rows = await rest(
      runtime,
      `/rest/v1/rider_trip_driver?trip_id=eq.${trip.id}&select=trip_id,first_name,make,model,color,plate,seats,driver_photo_path,vehicle_photo_path`,
      { method: "GET", token: user.token }
    );
    driver = rows[0] ?? null;
    const owners = await select(runtime, `/rest/v1/booked_trips?id=eq.${trip.id}&select=driver_user_id`);
    const owner = String(owners[0]?.driver_user_id ?? "");
    if (driver && UUID.test(owner)) {
      driver = {
        ...driver,
        driver_photo_path: ownedPhotoPath(driver.driver_photo_path, owner),
        vehicle_photo_path: ownedPhotoPath(driver.vehicle_photo_path, owner)
      };
    } else if (driver) {
      driver = { ...driver, driver_photo_path: "", vehicle_photo_path: "" };
    }
  }
  const liveRows = await rest(runtime, `/rest/v1/trip_live_driver?trip_id=eq.${trip.id}&select=latitude,longitude`, {
    method: "GET",
    token: user.token
  });
  const photos = {
    driver: user.role === "rider" ? await signedPhoto(runtime, driver?.driver_photo_path) : "",
    vehicle: user.role === "rider" ? await signedPhoto(runtime, driver?.vehicle_photo_path) : ""
  };
  return tripPayload(trip, driver, liveRows[0] ?? null, photos);
}
async function settleTrip(runtime, trip, charged, operatorFee) {
  if (charged < 1) {
    await rpc(runtime, "mark_ride_settled", { p_trip_id: trip.id }, "", true);
    return;
  }
  const token = requiredEnv(runtime, "PAYMENTS_SERVER_TOKEN");
  const response = await runtime.fetch(`${requiredEnv(runtime, "SUPABASE_URL")}/functions/v1/payments`, {
    method: "POST",
    headers: {
      authorization: `Bearer ${token}`,
      "content-type": "application/json"
    },
    body: JSON.stringify({
      action: "settle",
      args: {
        p_trip: trip.id,
        p_rider: trip.rider_user_id,
        p_payee_kind: "driver",
        p_driver: trip.driver_user_id,
        p_fleet: null,
        p_collected: charged,
        p_operator_fee: operatorFee,
        p_pickup: trip.pickup_label,
        p_dropoff: trip.dropoff_label,
        p_completed_at: (/* @__PURE__ */ new Date()).toISOString(),
        p_key: `settle:${trip.id}`,
        p_rider_charge: charged
      }
    })
  });
  const body = await response.json();
  if (!response.ok) throw new Error(body.error ?? "settlement failed");
  await rpc(runtime, "mark_ride_settled", { p_trip_id: trip.id }, "", true);
}
async function receiptFor(runtime, receiptId) {
  const receipts = await select(runtime, `/rest/v1/receipts?id=eq.${receiptId}&select=*`);
  return receipts[0];
}
async function completeTrip(runtime, user, tripId) {
  const rows = await select(runtime, `/rest/v1/booked_trips?id=eq.${tripId}&select=*`);
  const trip = rows[0];
  if (!trip) throw new Error("ride not found");
  if (user && trip.rider_user_id !== user.id && trip.driver_user_id !== user.id) throw new Error("ride not found");
  if (trip.receipt_id) {
    if (trip.settled !== true) {
      await settleTrip(runtime, trip, Number(trip.charged_cents ?? 0), Number(trip.operator_fee_cents ?? 0));
    }
    return receiptFor(runtime, String(trip.receipt_id));
  }
  if (trip.status !== "in_trip" && !(trip.status === "rider_cancelled" && trip.settlement_pending === true)) {
    throw new Error("ride cannot be completed");
  }
  if (user?.role === "driver" && trip.status === "in_trip") {
    await rpc(runtime, "assert_driver_can_complete", { p_trip_id: tripId }, "", true);
  }
  const quote = trip.locked_quote;
  if (!quote || !quote.trip) throw new Error("locked quote is missing");
  const cancelInCar = trip.status === "rider_cancelled";
  const settled = settleFare({
    quote,
    measured: {
      occupiedMilliMiles: quote.trip.occupiedMilliMiles,
      occupiedSeconds: quote.trip.occupiedSeconds,
      pickupMilliMiles: quote.trip.pickupMilliMiles,
      pickupSeconds: quote.trip.pickupSeconds
    },
    returnEarnedCents: 0,
    tipCents: 0
  });
  const split = settlementSplit(settled.lines);
  const quotedTotal = Number(trip.quoted_total_cents);
  const charged = cancelInCar ? quotedTotal : Math.min(quotedTotal, settled.fareCents);
  const holdRelease = Math.max(0, quotedTotal - charged);
  const { driverLines, operatorLines } = receiptLines(settled.lines);
  const lineSum = driverLines.reduce((sum, line) => sum + line.amountCents, 0) + operatorLines.reduce((sum, line) => sum + line.amountCents, 0);
  if (!cancelInCar && lineSum !== quotedTotal - holdRelease) {
    throw new Error("settled receipt does not balance");
  }
  const receiptId = crypto.randomUUID();
  const driverShare = cancelInCar ? Number(trip.driver_share_cents) : Math.max(0, split.driverCents);
  const operatorFee = Math.max(0, charged - driverShare);
  await rpc(
    runtime,
    "complete_ride_record",
    {
      p_trip_id: tripId,
      p_receipt_id: receiptId,
      p_charged_cents: charged,
      p_operator_fee_cents: operatorFee,
      p_driver_share_cents: driverShare,
      p_quoted_total_cents: quotedTotal,
      p_hold_release_cents: holdRelease,
      p_driver_lines: cancelInCar ? [{ label: "Fare", amountCents: driverShare }] : driverLines,
      p_operator_lines: cancelInCar ? [{ label: "Operator fee", amountCents: operatorFee, costType: "Operator fee" }] : operatorLines,
      p_car: trip.car_label
    },
    "",
    true
  );
  const fresh = (await select(runtime, `/rest/v1/booked_trips?id=eq.${tripId}&select=*`))[0];
  await settleTrip(runtime, fresh, charged, operatorFee);
  return receiptFor(runtime, String(fresh.receipt_id ?? receiptId));
}
async function cancelTrip(runtime, user, tripId) {
  const trip = await rpc(runtime, "cancel_ride", { p_trip_id: tripId }, user.token);
  if (trip.status === "rider_cancelled" && Number(trip.charged_cents) > 0) {
    await completeTrip(runtime, user, tripId);
    return { chargedCents: Number(trip.quoted_total_cents) };
  }
  return { chargedCents: 0 };
}
async function retrySettlements(runtime) {
  const rows = await rpc(runtime, "list_unsettled_rides", {}, "", true);
  const results = [];
  for (const row of Array.isArray(rows) ? rows : []) {
    const tripId = String(row.id ?? "");
    if (!UUID.test(tripId)) continue;
    try {
      await completeTrip(runtime, null, tripId);
      results.push({ id: tripId, ok: true });
    } catch (caught) {
      results.push({ id: tripId, ok: false, error: caught instanceof Error ? caught.message : "retry failed" });
    }
  }
  return { retried: results.length, results };
}
function timingSafeEqual(left, right) {
  const encoder = new TextEncoder();
  const a = encoder.encode(left);
  const b = encoder.encode(right);
  const length = Math.max(a.length, b.length);
  let diff = a.length === b.length ? 0 : 1;
  for (let i = 0; i < length; i += 1) {
    diff |= (a[i] ?? 0) ^ (b[i] ?? 0);
  }
  return diff === 0;
}
function serverToken(runtime, req) {
  const expected = runtime.env("PAYMENTS_SERVER_TOKEN") ?? "";
  const header = req.headers.get("authorization") ?? "";
  const token = header.toLowerCase().startsWith("bearer ") ? header.slice(7).trim() : "";
  return expected.length > 0 && timingSafeEqual(token, expected);
}
async function handleRidesRequest(req, runtime) {
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  try {
    const body = req.method === "GET" ? {} : await req.json();
    const action = typeof body.action === "string" ? body.action : new URL(req.url).searchParams.get("action") ?? "";
    if (action === "retrySettlements") {
      if (!serverToken(runtime, req)) throw new Error("sign in required");
      return json(200, await retrySettlements(runtime));
    }
    const user = await requireUser(runtime, req);
    if (action === "settings") {
      const settings = await rpc(runtime, "ride_settings", {}, user.token);
      return json(200, {
        pilotMode: settings.pilot_mode === true,
        ledgerOnlySettlement: settings.ledger_only_settlement === true,
        declineGraceSeconds: settings.decline_grace_seconds,
        approximatePilotRouting: settings.pilot_mode === true && settings.approximate_pilot_routing === true
      });
    }
    if (action === "quote") {
      const quoted = await quoteRequest(runtime, user, body);
      return json(200, {
        askedCount: quoted.askedCount,
        options: quoted.options,
        requestId: quoted.requestId,
        approximateRouting: quoted.approximateRouting,
        route: quoted.route
      });
    }
    if (action === "recheck") return json(200, await recheckQuote(runtime, user, body));
    if (action === "book") {
      if (user.role !== "rider") throw new Error("only a rider can book");
      await rpc(runtime, "book_quoted_ride", { p_quote_id: uuid(body.quoteId, "quote id") }, user.token);
      const trip = await readTrip(runtime, user);
      return json(200, { trip });
    }
    if (action === "active") {
      const tripId = typeof body.tripId === "string" ? uuid(body.tripId, "trip id") : void 0;
      return json(200, { trip: await readTrip(runtime, user, tripId) });
    }
    if (action === "offer") {
      const offer = await rpc(runtime, "read_driver_offer", {}, user.token);
      const active = await readTrip(runtime, user);
      return json(200, { offer, trip: active });
    }
    if (action === "accept") {
      await rpc(runtime, "driver_accept_ride", { p_trip_id: uuid(body.tripId, "trip id") }, user.token);
      return json(200, { trip: await readTrip(runtime, user) });
    }
    if (action === "decline") {
      await rpc(runtime, "driver_decline_ride", { p_trip_id: uuid(body.tripId, "trip id") }, user.token);
      return json(200, { declined: true });
    }
    if (action === "arrive") {
      await rpc(runtime, "driver_mark_arrived", { p_trip_id: uuid(body.tripId, "trip id") }, user.token);
      return json(200, { trip: await readTrip(runtime, user) });
    }
    if (action === "start") {
      await rpc(runtime, "start_ride", { p_trip_id: uuid(body.tripId, "trip id") }, user.token);
      return json(200, { trip: await readTrip(runtime, user) });
    }
    if (action === "complete") {
      const receipt = await completeTrip(runtime, user, uuid(body.tripId, "trip id"));
      return json(200, { receipt });
    }
    if (action === "cancel") return json(200, await cancelTrip(runtime, user, uuid(body.tripId, "trip id")));
    if (action === "riderPresence") {
      await rpc(
        runtime,
        "publish_rider_presence",
        {
          p_trip_id: uuid(body.tripId, "trip id"),
          p_lat: coord(body.lat, "latitude", -90, 90),
          p_lng: coord(body.lng, "longitude", -180, 180)
        },
        user.token
      );
      return json(200, { ok: true });
    }
    if (action === "simulate") {
      await rpc(
        runtime,
        "pilot_simulate_driver",
        {
          p_trip_id: uuid(body.tripId, "trip id"),
          p_lat: coord(body.lat, "latitude", -90, 90),
          p_lng: coord(body.lng, "longitude", -180, 180)
        },
        user.token
      );
      return json(200, { ok: true });
    }
    return json(400, { error: "unknown action" });
  } catch (caught) {
    const message = caught instanceof Error ? caught.message : "ride request failed";
    const status = /sign in|only a|pilot mode is off|not found/i.test(message) ? 403 : 400;
    return json(status, { error: message });
  }
}
export {
  handleRidesRequest,
  receiptLines
};
