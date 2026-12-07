// Screens for the throwaway mockup. The rules live in sim.js and fare.js.
(function () {
  "use strict";

  var map, layers;
  var pickMode = null;
  var lastSig = "";
  var lastFrame = 0;

  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function money(n) {
    return Fare.money(n);
  }

  function mi(n) {
    return Fare.milesText(n);
  }

  function mins(n) {
    if (n < 0) n = 0;
    if (n < 1) return Math.max(0, Math.round(n * 60)) + " sec";
    return (n < 10 ? n.toFixed(1) : Math.round(n)) + " min";
  }

  function personByRole() {
    return Sim.state.role === "driver" ? Sim.driver("alex") : Sim.rider("jordan");
  }

  function youId() {
    return Sim.state.role === "driver" ? "alex" : "jordan";
  }

  function starsOf(p) {
    var card = Sim.profile(p);
    var decline = "";
    if (Sim.state.q.showDeclineRate) {
      decline =
        " <span class='oq'>open question 24</span> Declined or N/A " +
        card.declined +
        " of " +
        card.manualReceived +
        " manual reviews.";
    }
    var label = card.isNew || card.stars == null ? "New" : card.stars.toFixed(2) + " stars";
    if (!card.isNew && card.stars != null) label += " · " + card.reviewCount + " reviews";
    if (card.isNew) label += " · " + card.reviewCount + " reviews";
    return "<span class='star'>" + esc(label) + "</span>" + decline;
  }

  function quoteLines(q) {
    var timeBit = q.emptyPerMinute ? " plus " + mins(q.pickupMin - (q.chainWaitMin || 0)) + " at the per-minute rate" : "";
    var lines = [
      "Occupied " + mi(q.occupiedMiles) + " mi × " + money(q.perMile) + " + " + mins(q.occupiedMin) + " × " + money(q.perMinute) + " = " + money(q.occupied),
      "Pickup empty " + mi(q.pickupMiles) + " mi" + timeBit + " = " + money(q.pickupCharge),
      "Return target: " + (q.targetKind === "home" ? "home (address not shown)" : "nearest zone edge") + ". Start " + mi(q.startDist) + " mi, dropoff " + mi(q.dropDist) + " mi, extra " + mi(q.extra) + " mi = " + money(q.returnCharge),
    ];
    if (q.timePart > 0) {
      lines.push("Return time part " + mins(q.returnMin) + " × " + money(q.perMinute) + " = " + money(q.timePart) + ". Mile part " + money(q.milePart) + ".");
    } else {
      lines.push("Return time part is not charged.");
    }
    if (q.minimumLift > 0) {
      lines.push("Minimum fare lifts the total by " + money(q.minimumLift) + ". That lift is not added to the hold.");
    }
    if (q.floorLift > 0) {
      lines.push("Earnings floor lifts the total by " + money(q.floorLift) + ".");
    }
    if (q.chainWaitMin > 0) {
      lines.push("This driver is finishing a ride. Pickup time includes " + mins(q.chainWaitMin) + " still left, then the drive from that dropoff.");
    }
    lines.push("Total " + money(q.total) + ". Return held pending: " + money(q.returnCharge) + ".");
    lines.push(q.emptyPerMinute
      ? "Open question 16: this quote charges empty drives per mile and per minute."
      : "Open question 16: this quote charges empty drives per mile only.");
    if (q.separateEmptyRate) lines.push("Open question 14: empty miles use a separate per-mile rate (" + money(q.mileRate) + ").");
    if (q.targetKind === "home") lines.push("Open question 20: the home distance is computed on this device. The rider is not shown the address.");
    return lines;
  }

  function holdInner(ride) {
    var d = Sim.driver(ride.driverId);
    var v = ride.hold.frozen || Sim.holdView(ride, d);
    if (!v) return "";
    var leftSec = ride.hold.startedAt + v.deadlineMin * 60 - Sim.state.t;
    var verb = v.status === "holding" ? "If the hold ended now" : "Settled (" + v.status + ")";
    return (
      "<strong>" + esc(verb) + ".</strong> " +
      "Extra (the p starting distance) " + mi(ride.hold.extra) + " mi. " +
      "Closest point still has " + mi(v.bestLeft) + " mi of that extra left. " +
      "Mile p = " + v.pMile.toFixed(2) + ", p^" + Sim.state.op.k.toFixed(2) + " = " + v.pMilePow.toFixed(3) +
      ", pay " + money(v.earnedMile) + " of " + money(ride.hold.milePart) + ". " +
      (ride.hold.timePart > 0
        ? "Time p = " + v.pTime.toFixed(2) + " (predicted drive left, not minutes spent), pay " + money(v.earnedTime) + " of " + money(ride.hold.timePart) + ". "
        : "No time part on this hold. ") +
      verb + ": " + money(v.earned) + " earned, " + money(v.released) + " released. " +
      "Held amount stays " + money(v.held) + ". " +
      (v.status === "holding" ? "Deadline in " + mins(leftSec / 60) + " (predicted extra drive plus " + ride.hold.cushionPct + "% cushion). " : "") +
      "At k = 2, halfway back is 25% of a part. k here is " + Sim.state.op.k.toFixed(2) + "."
    );
  }

  function banner() {
    return (
      "<section class='card infobanner'><p class='small' style='margin:0'>Throwaway design mockup. Not the app. Sample people, fake plates, no accounts, no payments. San Diego. The clock is simulated.</p></section>"
    );
  }

  function scenarioBanner() {
    var id = Sim.state.scenarioId;
    if (!id) return "";
    var found = null;
    for (var i = 0; i < Sim.scenarios.length; i++) if (Sim.scenarios[i].id === id) found = Sim.scenarios[i];
    if (!found) return "";
    return "<section class='card banner'><h2>" + esc(found.label) + "</h2><p style='margin:0'>" + esc(found.detail) + "</p></section>";
  }

  function pauseCard() {
    if (!Sim.state.paused && !Sim.state.pauseReason) return "";
    return (
      "<section class='card banner'><p style='margin:0 0 8px'>" + esc(Sim.state.pauseReason || "Clock paused.") + "</p>" +
      "<div class='row'><button type='button' data-act='run'>Run the clock</button>" +
      "<button type='button' class='primary' data-act='grace-end'>Let the grace window end</button></div></section>"
    );
  }

  function promptCard() {
    var p = Sim.state.prompt;
    if (!p) return "";
    if (p.kind === "price") {
      return (
        "<section class='card banner'><h2>Price changed</h2><p>The list showed " + money(p.was) + ". The driver's price now is <strong>" + money(p.total) + "</strong>. It locks if you confirm.</p>" +
        "<div class='row'><button type='button' class='primary' data-act='confirm-price'>Confirm new price</button><button type='button' data-act='dismiss-prompt'>Back</button></div></section>"
      );
    }
    if (p.kind === "forfeit") {
      return (
        "<section class='card badbanner'><h2>Go offline during the return</h2><p>" + esc(p.text) + "</p>" +
        "<div class='row'><button type='button' class='bad' data-act='confirm-forfeit'>Forfeit and go offline</button><button type='button' data-act='dismiss-prompt'>Stay online</button></div></section>"
      );
    }
    return "";
  }

  function rideCard(ride, viewer) {
    var d = Sim.driver(ride.driverId);
    var who = Sim.rider(ride.riderId);
    var html = "<section class='card'><h2>" + esc(ride.status === "ended" || ride.status === "done" ? "Ride over" : "This ride") + "</h2>";
    html += "<p class='small'>" + esc(who.name) + " with " + esc(d.name) + " · " + esc(ride.pickup.name) + " → " + esc(ride.dropoff.name) + "</p>";
    html += "<ul class='clean quote'>";
    quoteLines(ride.quote).forEach(function (line) {
      html += "<li>" + esc(line) + "</li>";
    });
    if (ride.returnDropped) html += "<li>A chain removed the return of " + money(ride.returnDropped) + ". The rest of the locked quote stayed.</li>";
    html += "</ul>";
    html += "<p><strong>Pay now: " + money(ride.pay || 0) + ".</strong> " + esc(ride.endReason || ride.status) + ".</p>";
    if (ride.status === "grace") {
      html += "<p id='gracecount' class='money'>Grace window.</p>";
      if (viewer === "alex") {
        html += "<div class='row'><button type='button' class='primary' data-act='decline'" + rideAttr(ride) + ">Decline</button><button type='button' data-act='grace-end'>Let the grace window end</button></div>";
        html += "<p class='small'>A decline here has no charge and no stars.</p>";
      } else {
        html += "<p class='small'>The driver can decline inside the grace window. There is no penalty if they do.</p>";
      }
    }
    if (ride.status === "chainWait") html += "<p>Waiting while " + esc(d.name) + " finishes the current ride. Live location is on.</p>";
    if (ride.status === "toPickup" || ride.status === "chainWait") {
      html += "<p class='small'>Live location is shared both ways until pickup. Open question 19: a driver who has not started toward the chosen point in " + Sim.state.q.noShowIdleMin + " min is a no-show. Arrival slipping " + Sim.state.q.arrivalSlipMin + " min past the quote is a no-show too.</p>";
      var pin = Fare.haversineMiles(d.pos, ride.pickup);
      var live = Fare.haversineMiles(d.pos, ride.riderLive);
      var far = Fare.haversineMiles(ride.pickup, ride.riderLive);
      html += "<p id='approach' class='small'>Chosen point: " + (ride.chosen === "live" ? "rider's live location" : "pickup pin") + ". " + mi(ride.chosen === "live" ? live : pin) + " mi away.</p>";
      if (far > Sim.state.q.farFromPinMi) {
        html += "<p class='oq'>open question 22</p> <span class='small'>The rider is " + mi(far) + " mi from the pin. No rule is set. The driver can still pick the pin or the live location.</span>";
      }
      if (viewer === "alex") {
        html += "<div class='row'><button type='button' data-act='choose' data-which='pin'" + rideAttr(ride) + " aria-pressed='" + (ride.chosen === "pin") + "'>Drive to the pin</button>";
        html += "<button type='button' data-act='choose' data-which='live'" + rideAttr(ride) + " aria-pressed='" + (ride.chosen === "live") + "'>Drive to the live location</button></div>";
        html += driveButtons(ride);
        html += "<div class='row'><button type='button' class='primary' data-act='arrived'" + rideAttr(ride) + ">Arrived</button><button type='button' class='bad' data-act='cancel-driver'" + rideAttr(ride) + ">Cancel ride</button></div>";
        html += "<p class='small'>Arrived works only when GPS is at the point you chose (about " + mi(Sim.ARRIVE_MI) + " mi in this mockup).</p>";
      }
      if (viewer === "jordan" && ride.riderId === "jordan") {
        html += "<div class='row'><button type='button' class='bad' data-act='cancel-rider'" + rideAttr(ride) + ">Cancel ride</button><button type='button' data-act='mutual'" + rideAttr(ride) + ">Cancel together</button></div>";
      }
    }
    if (ride.status === "waiting") {
      html += "<p id='waitcount'>Free wait.</p>";
      html += "<p class='small'>The driver must stay at the pickup. There is no wait fee. Leaving means the rider pays nothing.</p>";
      if (viewer === "alex") {
        html += driveButtons(ride);
        html += "<div class='row'><button type='button' class='primary' data-act='noshow'" + rideAttr(ride) + ">Mark no-show</button><button type='button' class='bad' data-act='leave'" + rideAttr(ride) + ">Leave the pickup</button><button type='button' data-act='start'" + rideAttr(ride) + ">Start the ride</button></div>";
      }
      if (viewer === "jordan") {
        html += "<div class='row'><button type='button' class='primary' data-act='start'" + rideAttr(ride) + ">I'm in the car</button><button type='button' data-act='cancel-rider'" + rideAttr(ride) + ">Cancel ride</button><button type='button' data-act='mutual'" + rideAttr(ride) + ">Cancel together</button></div>";
      }
    }
    if (ride.status === "onTrip") {
      html += "<p class='small'>Live location has stopped.</p><p id='progressline'></p>";
      if (viewer === "alex") html += driveButtons(ride);
      html += "<div class='row'>";
      if (viewer === "jordan") html += "<button type='button' class='bad' data-act='cancel-rider'" + rideAttr(ride) + ">Cancel ride</button>";
      if (viewer === "alex") html += "<button type='button' class='bad' data-act='cancel-driver'" + rideAttr(ride) + ">Cancel ride</button>";
      html += "<button type='button' data-act='mutual'" + rideAttr(ride) + ">Cancel together</button>";
      if (viewer === "alex" && d.chaining) html += "<button type='button' data-act='chain'" + rideAttr(ride) + ">Sim tool: a rider at the dropoff books next</button>";
      html += "</div>";
      html += "<p class='small'>Cancel in the car charges the locked fare. Cancel together charges distance and time so far, with no return and no reviews.</p>";
    }
    if (ride.status === "return") {
      html += "<div id='holdbox' class='quote'>" + holdInner(ride) + "</div>";
      if (viewer === "alex") {
        html += driveButtons(ride);
        html += "<div class='row'><button type='button' data-act='chain-here'>Sim tool: a rider books you here</button><button type='button' class='warn' data-act='offline'>Go offline</button></div>";
      }
      html += "<p class='small'>Driving away does not erase the closest point, and it does not earn more. Minutes spent do not raise the time part.</p>";
    }
    if (ride.hold && ride.status !== "return") html += "<div class='quote'>" + holdInner(ride) + "</div>";
    if (ride.mutualFrom && ride.status !== "ended" && ride.status !== "done") {
      html += "<p><strong>" + esc(ride.mutualFrom) + "</strong> proposed canceling together.</p>";
      var other = ride.mutualFrom === "jordan" ? "alex" : "jordan";
      if (viewer === other || (viewer === "jordan" && ride.mutualFrom === "alex") || (viewer === "alex" && ride.mutualFrom === "jordan")) {
        html += "<button type='button' class='primary' data-act='mutual'" + rideAttr(ride) + ">Accept cancel together</button>";
      }
    }
    if (ride.endReason === "driver-noshow" && viewer === "jordan" && ride.riderId === "jordan") {
      html += "<button type='button' class='primary' data-act='rebook'>Rebook next best</button>";
    }
    if (ride.endReason === "driver-noshow" || ride.endReason === "rider-noshow") {
      html += "<p><button type='button' data-act='dispute'>Dispute this no-show (open question 21)</button></p>";
    }
    if (ride.status === "onTrip" || ride.endReason === "mutual") {
      html += "<p><button type='button' data-act='safety'>Safety report (open question 23)</button></p>";
    }
    if (viewer === "alex" && (ride.status === "toPickup" || ride.status === "onTrip" || ride.status === "grace" || ride.status === "waiting")) {
      html += "<p><button type='button' data-act='skip'" + rideAttr(ride) + ">Sim tool: skip to the dropoff</button></p>";
    }
    html += rateBox(ride, viewer);
    html += "</section>";
    return html;
  }

  function driveButtons(ride) {
    var mode = Sim.state.driveMode;
    function b(id, label) {
      var show = true;
      if (id === "pickup" && ride.status !== "toPickup" && ride.status !== "chainWait") show = false;
      if (id === "dropoff" && ride.status !== "onTrip") show = false;
      if (id === "return" && ride.status !== "return") show = false;
      if (!show && id !== "away" && id !== "stop") return "";
      if (id === "away" && ride.status !== "toPickup" && ride.status !== "waiting" && ride.status !== "onTrip" && ride.status !== "return") return "";
      return "<button type='button' data-act='drive' data-mode='" + id + "' aria-pressed='" + (mode === id) + "'>" + label + "</button>";
    }
    return "<div class='row'>" + b("pickup", "Drive to the pickup") + b("dropoff", "Drive to the dropoff") + b("return", "Drive the return") + b("away", "Drive away") + b("stop", "Stop") + "</div>";
  }

  function rateBox(ride, viewer) {
    var author = viewer;
    if (viewer === "jordan") author = "jordan";
    if (viewer === "alex") author = "alex";
    if (ride.canRate.indexOf(author) === -1 || ride.rated[author]) return reviewListFor(ride);
    var reasons = ride.endReason === "done"
      ? ["Smooth trip", "The car did not match", "Other"]
      : ["I was left waiting", "Too late", "Other"];
    var html = "<h3>Rate</h3><div class='row'>";
    for (var s = 1; s <= 5; s++) html += "<button type='button' data-act='star' data-stars='" + s + "'>" + s + "</button>";
    html += "</div><div class='row'>";
    reasons.forEach(function (reason) {
      html += "<button type='button' data-act='reason' data-reason='" + esc(reason) + "'>" + esc(reason) + "</button>";
    });
    html += "</div><p class='small'>Selected: " + draftStars + " stars. " + esc(draftReason || "No reason yet") + ". A cancel or no-show rating counts only if the other person confirms it, or does not respond. Decline and N/A stay visible with no stars.</p>";
    html += "<button type='button' class='primary' data-act='send-rate'" + rideAttr(ride) + ">Send rating</button>";
    return html + reviewListFor(ride);
  }

  var draftStars = 5;
  var draftReason = "";

  function reviewListFor(ride) {
    var html = "";
    var list = Sim.state.reviews.filter(function (r) { return r.rideId === ride.id && !r.removed; });
    if (!list.length) return html;
    html += "<h3>Reviews on this ride</h3>";
    list.forEach(function (r) {
      html += reviewBlock(r);
    });
    return html;
  }

  function reviewBlock(r) {
    var subject = Sim.driver(r.subjectId) || Sim.rider(r.subjectId);
    var author = r.authorId === "auto" ? "Automatic" : ((Sim.driver(r.authorId) || Sim.rider(r.authorId) || {}).name || r.authorId);
    var starBit = r.counts && r.stars != null ? r.stars + " stars, counts" : "no stars in the average";
    var html = "<p><strong>" + esc(author) + "</strong> on " + esc(subject ? subject.name : "") + ". " + esc(r.reason) + " ";
    if (r.automatic) html += "<span class='oq'>automatic</span> ";
    html += "<span class='small'>" + esc(r.status) + " · " + esc(starBit) + "</span></p>";
    var viewer = youId();
    if (r.subjectId === viewer && r.kind !== "trip" && !r.removed && (r.status === "pending" || r.status === "open")) {
      html += "<div class='row'><button type='button' data-act='respond' data-id='" + r.id + "' data-response='confirm'>Confirm</button>";
      html += "<button type='button' data-act='respond' data-id='" + r.id + "' data-response='decline'>Decline</button>";
      html += "<button type='button' data-act='respond' data-id='" + r.id + "' data-response='na'>N/A</button></div>";
      if (r.automatic) html += "<p class='small'>Decline or N/A does not take an automatic 1-star off the average.</p>";
    }
    if (r.automatic && !r.removed && viewer === r.subjectId) {
      html += "<button type='button' data-act='glitch' data-id='" + r.id + "'>Sim tool: recorded GPS outage</button>";
    }
    return html;
  }

  function riderPanel() {
    var j = Sim.rider("jordan");
    var trip = Sim.state.trip;
    var html = scenarioBanner();
    html += "<section class='card'><h2>Your trip</h2>";
    html += "<div class='split'>";
    html += placeSelect("pickup", "Pickup", trip.pickup);
    html += placeSelect("dropoff", "Dropoff", trip.dropoff);
    html += "</div>";
    html += "<div class='row'><button type='button' data-act='pick' data-which='pickup'>Drop pickup on the map</button><button type='button' data-act='pick' data-which='dropoff'>Drop dropoff on the map</button></div>";
    if (pickMode) html += "<p class='small'>Tap the map to set " + esc(pickMode) + ".</p>";
    html += "<label><span>Sort</span><select data-change='sort'>";
    [["cheapest", "Cheapest fare, within your max wait"], ["wait", "Shortest wait"], ["dropoff", "Earliest dropoff"]].forEach(function (opt) {
      html += "<option value='" + opt[0] + "'" + (j.sort === opt[0] ? " selected" : "") + ">" + opt[1] + "</option>";
    });
    html += "</select></label>";
    html += "<div class='split'><label><span>Maximum wait (minutes)</span><input type='number' min='1' step='1' value='" + j.maxWaitMin + "' data-change='maxwait'></label>";
    html += "<label><span>Minimum stars (no default is shipped)</span><input type='number' min='1' max='5' step='0.1' placeholder='Unset' value='" + (j.minStars == null ? "" : j.minStars) + "' data-change='rmin'></label></div>";
    html += "<label class='check'><input type='checkbox' data-change='newdrivers'" + (j.acceptNewDrivers ? " checked" : "") + "> Accept new drivers</label>";
    html += "<p class='small'>You are " + starsOf(j) + ". A new driver bypasses your star minimum when this is on. There is no acceptance-rate filter.</p>";
    html += "<label class='check'><input type='checkbox' data-change='q16'" + (Sim.state.q.emptyPerMinute ? " checked" : "") + "> Charge empty drives per minute too <span class='oq'>open question 16</span></label>";
    var age = Math.max(0, 30 - (Sim.state.t - Sim.state.listAt));
    html += "<p class='small' id='refreshline'>List refreshes in " + Math.ceil(age) + " sec. A tap re-checks the price.</p>";
    html += "</section>";
    var rows = Sim.state.list;
    var best = Sim.bestMatch(rows);
    html += "<section class='card'><h2>Best Match</h2>";
    if (!best) html += "<p>No driver fits these filters.</p>";
    else {
      var bd = Sim.driver(best.id);
      html += "<p><strong>" + esc(bd.name) + "</strong> · " + money(best.quote.total) + " · pickup " + mins(best.quote.pickupMin) + "</p>";
      html += "<p class='small'>Best Match balances the fare and the wait. The mix is not specified in the docs. This mockup uses 60% fare and 40% wait, inside your maximum wait. <span class='oq'>placeholder</span></p>";
      html += "<button type='button' class='primary' data-act='book' data-id='" + esc(best.id) + "'>Book Best Match</button>";
    }
    html += "</section>";
    html += "<section class='card'><h2>Drivers</h2>";
    if (!rows.length) html += "<p>Nobody is offered for this trip. If you expected Alex, go to Driver and tap Go online, or load a scenario below.</p>";
    rows.forEach(function (row) {
      html += driverListing(row);
    });
    html += "</section>";
    var active = Sim.riderRide("jordan");
    if (active) html += rideCard(active, "jordan");
    else html += recentRide("jordan");
    html += inbox("jordan");
    return html;
  }

  function placeSelect(which, label, current) {
    var known = false;
    Sim.places.forEach(function (p) { if (p.name === current.name) known = true; });
    var html = "<label><span>" + label + "</span><select data-change='" + which + "'>";
    if (!known) html += "<option value='' selected>" + esc(current.name || "Custom pin") + "</option>";
    Sim.places.forEach(function (p) {
      html += "<option value='" + esc(p.id) + "'" + (current.name === p.name ? " selected" : "") + ">" + esc(p.name) + "</option>";
    });
    html += "</select></label>";
    return html;
  }

  function rideAttr(ride) {
    return " data-ride='" + ride.id + "'";
  }

  function driverListing(row) {
    var d = Sim.driver(row.id);
    var card = Sim.profile(d);
    var q = row.quote;
    var html = "<article style='border-top:1px solid var(--line);padding-top:8px;margin-top:8px'>";
    html += "<h3 style='margin:0'>" + esc(d.name) + (d.you ? " <span class='tag'>(you)</span>" : "") + (card.isNew ? " <span class='oq'>new</span>" : "") + "</h3>";
    html += "<p class='small' style='margin:4px 0'>" + starsOf(d) + "<br>" + esc(d.car) + " · plate " + esc(d.plate) + " (not verified)<br>" + esc(d.blurb) + "</p>";
    html += "<p class='money'><strong>" + money(q.total) + "</strong> · pickup " + mins(q.pickupMin) + " · dropoff " + mins(q.pickupMin + q.occupiedMin) + "</p>";
    html += "<ul class='clean small quote'>";
    quoteLines(q).forEach(function (line) { html += "<li>" + esc(line) + "</li>"; });
    html += "</ul>";
    html += "<button type='button' class='primary' data-act='book' data-id='" + esc(d.id) + "'>Book " + esc(d.name.split(" ")[0]) + "</button>";
    html += "</article>";
    return html;
  }

  function recentRide(personId) {
    for (var i = 0; i < Sim.state.rides.length; i++) {
      var r = Sim.state.rides[i];
      if (r.riderId === personId || r.driverId === personId) {
        if (r.status === "ended" || r.status === "done") return rideCard(r, personId === "alex" ? "alex" : "jordan");
      }
    }
    return "";
  }

  function inbox(personId) {
    var pending = Sim.state.reviews.filter(function (r) {
      return r.subjectId === personId && !r.removed && r.kind !== "trip" && (r.status === "pending" || r.status === "open");
    });
    if (!pending.length) return "";
    var html = "<section class='card'><h2>Respond to a review</h2>";
    pending.forEach(function (r) { html += reviewBlock(r); });
    html += "<p class='small'>The window is " + Sim.state.op.responseWindowHours + " hours. Silence becomes No response. <button type='button' data-act='end-window'>Sim tool: treat the window as ended</button></p></section>";
    return html;
  }

  function driverPanel() {
    var d = Sim.driver("alex");
    var html = scenarioBanner();
    html += "<section class='card'><h2>Alex Rivera</h2><p class='small'>" + starsOf(d) + "</p>";
    if (d.online) html += "<p><strong>Online.</strong> Rides auto-accept.</p>";
    else html += "<p><strong>Offline.</strong> There is no lockout. Tap Go online when you want.</p>";
    var limit = Sim.state.op.cancelsBeforeOffline;
    if (d.online && Sim.state.cancelStreak >= limit - 1 && Sim.state.cancelStreak < limit) {
      html += "<p class='banner card'>1 more cancel and you'll be put offline.</p>";
    }
    html += "<div class='row'>";
    if (!d.online) html += "<button type='button' class='primary' data-act='online'>Go online</button>";
    else html += "<button type='button' class='warn' data-act='offline'>Go offline</button>";
    html += "<button type='button' data-act='hybrid' aria-pressed='" + (d.hidden ? "true" : "false") + "'>Hybrid edit " + (d.hidden ? "on" : "off") + "</button></div>";
    if (d.offlineAt != null) html += "<p id='offlinein'>Going offline.</p>";
    html += "<p class='small'>Quick offline takes 30 seconds, the same delay as a price change. Hybrid edit hides you from new riders while you change rates. The current ride continues. A lost signal does not forfeit a return. Going offline during a hold does, after a warning.</p>";
    var offer = Sim.explainOffer(d, Sim.rider("jordan"), Sim.state.trip.pickup, Sim.state.trip.dropoff);
    var preview = Sim.quoteAlex();
    html += "<h3>Jordan's selected trip</h3>";
    if (offer) html += "<p>" + esc(offer) + "</p>";
    else html += "<p>This trip would be offered.</p>";
    html += "<ul class='clean small'>";
    quoteLines(preview).forEach(function (line) { html += "<li>" + esc(line) + "</li>"; });
    html += "</ul>";
    if (d.headingHome || d.clockOff != null) {
      html += "<p class='small'>Heading home is " + (d.headingHome ? "on" : "off") + ". Clock-off is " + (d.clockOff == null ? "off" : "on") + ". They are separate switches. Both can be on. There is no combined button.</p>";
    }
    html += "</section>";
    html += ratesCard(d);
    html += zoneCard(d);
    var serving = Sim.servingRide("alex");
    var incoming = Sim.incomingRide("alex");
    if (serving) html += rideCard(serving, "alex");
    if (incoming && (!serving || incoming.id !== serving.id)) html += rideCard(incoming, "alex");
    if (!serving && !incoming) html += recentRide("alex");
    html += "<section class='card'><h2>Sample request</h2><p class='small'>These are not on the product. They ask a sample rider to book you, if your filters allow it.</p><div class='row'>";
    ["riley", "casey", "drew"].forEach(function (id) {
      var r = Sim.rider(id);
      var card = Sim.profile(r);
      html += "<button type='button' data-act='request' data-id='" + id + "'>" + esc(r.name.split(" ")[0]) + (card.isNew ? " (new)" : " (" + (card.stars == null ? "new" : card.stars.toFixed(1)) + ")") + "</button>";
    });
    html += "</div></section>";
    html += inbox("alex");
    return html;
  }

  function ratesCard(d) {
    var cost = Fare.trueCostPerMile(d.cost);
    var html = "<section class='card'><h2>Rates</h2>";
    html += "<p class='small'>Suggested per mile " + money(cost.suggested) + ". True cost " + money(cost.cost) + " (car " + money(cost.car) + ", fuel " + money(cost.fuel) + ", maintenance " + money(cost.maintenance) + ", fixed " + money(cost.fixed) + "). The $20,000 car over 200,000 miles is $0.10 when resale is left out. Empty miles are not in this rate. Riders do not see the cost.</p>";
    html += "<div class='split'>";
    [["c-car", "Car price", d.cost.carPrice], ["c-life", "Lifetime miles", d.cost.lifetimeMiles], ["c-fuel", "Fuel price", d.cost.fuelPrice], ["c-mpg", "Miles per gallon", d.cost.mpg], ["c-maint", "Maintenance per mile", d.cost.maintenancePerMile], ["c-fixed", "Yearly fixed costs", d.cost.yearlyFixed], ["c-year", "Miles driven in a year", d.cost.yearlyMiles], ["c-want", "Earnings wanted per mile", d.cost.earningsWanted]].forEach(function (row) {
      html += "<label><span>" + row[1] + "</span><input type='number' step='0.01' id='" + row[0] + "' value='" + row[2] + "' data-change='cost' data-key='" + row[0] + "'></label>";
    });
    html += "</div>";
    html += "<label class='check'><input type='checkbox' data-change='resale'" + (d.cost.useResale ? " checked" : "") + "> Subtract resale (optional)</label>";
    html += "<p><button type='button' data-act='use-suggest'>Put the suggestion in the per-mile box</button></p>";
    html += "<div class='split'>";
    html += "<label><span>Per mile</span><input id='permile' type='number' min='0' step='0.05' value='" + (d.formPerMile != null ? Number(d.formPerMile).toFixed(2) : d.perMile) + "'></label>";
    html += "<label><span>Per minute</span><input id='permin' type='number' min='0' step='0.05' value='" + d.perMinute + "'></label>";
    html += "<label><span>Minimum fare (optional)</span><input id='minfare' type='number' min='0' step='0.5' placeholder='Unset' value='" + (d.minimumFare == null ? "" : d.minimumFare) + "'></label>";
    if (Sim.state.q.separateEmptyRate) {
      html += "<label><span>Empty-drive per mile <span class='oq'>open question 14</span></span><input id='emptymile' type='number' min='0' step='0.05' value='" + d.emptyPerMile + "'></label>";
    }
    html += "</div>";
    html += "<button type='button' class='primary' data-act='save-rates'>Save rates</button>";
    if (d.pending) html += "<p id='ratein' class='small'>Pending " + money(d.pending.perMile) + " per mile and " + money(d.pending.perMinute) + " per minute. They go live in 30 seconds. A booked ride keeps its price.</p>";
    html += "<label class='check'><input type='checkbox' data-change='q14'" + (Sim.state.q.separateEmptyRate ? " checked" : "") + "> Use a separate empty-drive per-mile rate <span class='oq'>open question 14</span></label>";
    html += "<label class='check'><input type='checkbox' data-change='q16'" + (Sim.state.q.emptyPerMinute ? " checked" : "") + "> Empty drives include per-minute <span class='oq'>open question 16</span></label>";
    html += "</section>";
    return html;
  }

  function zoneCard(d) {
    var html = "<section class='card'><h2>Zone, home, chaining</h2>";
    html += "<label><span>Zone center</span><select data-change='zone'>";
    var zoneKnown = false;
    Sim.places.forEach(function (p) { if (p.name === d.zone.name) zoneKnown = true; });
    if (!zoneKnown) html += "<option value='' selected>" + esc(d.zone.name) + "</option>";
    Sim.places.forEach(function (p) {
      html += "<option value='" + p.id + "'" + (d.zone.name === p.name ? " selected" : "") + ">" + esc(p.name) + "</option>";
    });
    html += "</select></label>";
    html += "<label><span>Zone radius (miles)</span><input type='number' min='0.2' step='0.1' value='" + d.zone.radius + "' data-change='radius'></label>";
    html += "<p class='small'>The return target is the nearest edge, not the center. The rider pays only the extra distance past where you already were.</p>";
    html += "<label><span>Home address (stays on this screen)</span><select data-change='home'>";
    var homeKnown = !d.home;
    Sim.places.forEach(function (p) { if (d.home && p.name === d.home.name) homeKnown = true; });
    html += "<option value=''" + (!d.home ? " selected" : "") + ">Unset</option>";
    if (d.home && !homeKnown) html += "<option value='keep' selected>" + esc(d.home.name) + "</option>";
    Sim.places.forEach(function (p) {
      html += "<option value='" + p.id + "'" + (d.home && d.home.name === p.name ? " selected" : "") + ">" + esc(p.name) + "</option>";
    });
    html += "</select></label>";
    html += "<label class='check'><input type='checkbox' data-change='heading'" + (d.headingHome ? " checked" : "") + "> Heading home</label>";
    html += "<p class='small'>Heading home does not turn on by itself, does not filter rides, and has no daily cap. It only changes the return target. You earn the return by getting back to the start distance from home, not all the way home.</p>";
    var clockVal = "";
    if (d.clockOff != null) {
      var abs = ((d.clockOff % (24 * 60)) + 24 * 60) % (24 * 60);
      var hh = Math.floor(abs / 60);
      var mm = Math.floor(abs % 60);
      clockVal = (hh < 10 ? "0" : "") + hh + ":" + (mm < 10 ? "0" : "") + mm;
    }
    html += "<label><span>Clock-off time (optional, separate switch)</span><input type='time' value='" + clockVal + "' data-change='clock'></label>";
    html += "<p class='small'>When set, you are not offered a ride whose dropoff plus the drive home would pass this time. There is no maximum trip distance. It can be on with heading home, or without it.</p>";
    html += "<label class='check'><input type='checkbox' data-change='chain'" + (d.chaining ? " checked" : "") + "> Ride chaining</label>";
    html += "<label><span>Chaining radius around the dropoff (miles, no default is shipped)</span><input type='number' min='0.2' step='0.1' value='" + d.chainRadius + "' data-change='chainradius'></label>";
    html += "<div class='split'><label><span>Minimum rider stars</span><input type='number' min='1' max='5' step='0.1' placeholder='Unset' value='" + (d.minStars == null ? "" : d.minStars) + "' data-change='dmin'></label></div>";
    html += "<label class='check'><input type='checkbox' data-change='newriders'" + (d.acceptNewRiders ? " checked" : "") + "> Accept new riders</label>";
    html += "<p class='small'>You do not browse rider ratings. Auto-accept uses this minimum. A new rider bypasses it when the toggle is on.</p>";
    html += "</section>";
    return html;
  }

  function operatorPanel() {
    var op = Sim.state.op;
    var q = Sim.state.q;
    var html = "";
    html += "<section class='card'><h2>Legal and local rules</h2><p class='small'>The operator controls these. They are published. This is not legal advice.</p>";
    html += "<label><span>Region</span><select data-change='region'><option value='none'" + (op.region === "none" ? " selected" : "") + ">None</option><option value='california'" + (op.region === "california" ? " selected" : "") + ">California (example)</option></select></label>";
    if (op.region === "california") html += "<p class='small'>California is the founder's example of a Proposition 22 earnings floor. The project does not ship a dollar amount. This is not legal advice.</p>";
    html += "<label><span>Earnings floor (blank means none)</span><input type='number' min='0' step='0.5' placeholder='Operator enters this' value='" + (op.earningsFloor == null ? "" : op.earningsFloor) + "' data-change='floor'></label>";
    ["license", "insurance", "background", "vehicle"].forEach(function (key) {
      html += "<label class='check'><input type='checkbox' data-change='check' data-key='" + key + "'" + (op.checks[key] ? " checked" : "") + "> " + key + " check <span class='oq'>default not set</span></label>";
    });
    html += "<label><span>Routing engine</span><select data-change='engine'>";
    ["Valhalla", "OSRM", "GraphHopper"].forEach(function (name) {
      html += "<option" + (op.engine === name ? " selected" : "") + ">" + name + "</option>";
    });
    html += "</select></label><p class='small'>This mockup does not call an engine. It uses straight-line miles. Traffic feed: none.</p>";
    html += "<label class='check'><input type='checkbox' data-change='flag' data-key='autoReviewDriverCancel'" + (op.autoReviewDriverCancel ? " checked" : "") + "> Automatic review when a driver cancels outside the grace window</label>";
    html += "<label class='check'><input type='checkbox' data-change='flag' data-key='autoReviewRiderCancel'" + (op.autoReviewRiderCancel ? " checked" : "") + "> Automatic review when a rider cancels</label>";
    html += "<label class='check'><input type='checkbox' data-change='flag' data-key='autoReviewDriverNoShow'" + (op.autoReviewDriverNoShow ? " checked" : "") + "> Automatic review when a driver does not come</label>";
    html += "<label class='check'><input type='checkbox' data-change='flag' data-key='autoReviewRiderNoShow'" + (op.autoReviewRiderNoShow ? " checked" : "") + "> Automatic review when a rider is not at the pickup</label>";
    html += "<div class='split'>";
    html += numField("Cancels in a row before offline", op.cancelsBeforeOffline, "cancels", "1", "1");
    html += numField("Free wait before a rider no-show (minutes)", op.freeWaitMin, "wait", "1", "1");
    html += numField("Review response window (hours)", op.responseWindowHours, "window", "1", "1");
    html += "</div></section>";

    html += "<section class='card'><h2>Personal choices</h2><p class='small'>The rider or the driver sets these. Shown here so an operator can see them. They are not operator knobs.</p>";
    var a = Sim.driver("alex");
    var j = Sim.rider("jordan");
    html += "<table><tr><th>Alex per mile / per minute</th><td>" + money(a.perMile) + " / " + money(a.perMinute) + "</td></tr>";
    html += "<tr><th>Alex minimum fare</th><td>" + (a.minimumFare == null ? "Unset" : money(a.minimumFare)) + "</td></tr>";
    html += "<tr><th>Alex zone</th><td>" + esc(a.zone.name) + ", radius " + a.zone.radius + " mi</td></tr>";
    html += "<tr><th>Heading home</th><td>" + (a.headingHome ? "On" : "Off") + "</td></tr>";
    html += "<tr><th>Clock-off</th><td>" + (a.clockOff == null ? "Unset" : "Set") + "</td></tr>";
    html += "<tr><th>Chaining</th><td>" + (a.chaining ? "On, " + a.chainRadius + " mi" : "Off") + "</td></tr>";
    html += "<tr><th>Jordan minimum stars</th><td>" + (j.minStars == null ? "Unset" : j.minStars) + "</td></tr>";
    html += "<tr><th>Accept new drivers / riders</th><td>" + (j.acceptNewDrivers ? "Drivers on" : "Drivers off") + " · " + (a.acceptNewRiders ? "riders on" : "riders off") + "</td></tr></table></section>";

    html += "<section class='card'><h2>Market tuning</h2><p class='small'>The operator may move these only inside bounds. Where the docs say TBD, the control below is a placeholder and is marked.</p>";
    html += "<label><span id='klabel'>Partial-pay exponent k = " + op.k.toFixed(2) + " (allowed 1.25 to 4)</span><input type='range' min='1.25' max='4' step='0.05' value='" + op.k + "' data-liveinput='k'></label>";
    html += "<p class='small'>Halfway back at k = 2 earns 25% of that part. Changing k changes how the current hold pays out. It does not change the rider's locked price. A test may do that only on the drive back.</p>";
    html += "<label><span>Traffic cushion " + q.cushionPct + "% <span class='oq'>open question 15</span></span><input type='range' min='0' max='80' step='5' value='" + q.cushionPct + "' data-liveinput='cushion'></label>";
    html += "<p class='small'>The percentage is not set. This slider is a placeholder from 0% to 80%. The cushion changes the deadline only, on the next hold. It does not change the amount held.</p>";
    html += numField("Decline grace window (seconds). Placeholder bounds in this mockup are 15 to 90. The real bounds are not set.", op.graceSec, "grace", "15", "5");
    html += numField("Reviews before a user is no longer new. <span class='oq'>open question 12</span> Placeholder 1 to 20.", q.newUserReviews, "newcount", "1", "1");
    html += "</section>";

    html += "<section class='card'><h2>Open questions in this mockup</h2>";
    html += "<label class='check'><input type='checkbox' data-change='q16'" + (q.emptyPerMinute ? " checked" : "") + "> Q16 empty drives include per-minute</label>";
    html += "<label class='check'><input type='checkbox' data-change='q14'" + (q.separateEmptyRate ? " checked" : "") + "> Q14 separate empty-drive per-mile rate</label>";
    html += "<label class='check'><input type='checkbox' data-change='q11'" + (q.riderGrace ? " checked" : "") + "> Q11 riders get a cancel grace window (no automatic review inside it)</label>";
    html += "<label class='check'><input type='checkbox' data-change='q24'" + (q.showDeclineRate ? " checked" : "") + "> Q24 show how often someone declines reviews</label>";
    html += "<div class='split'>";
    html += numField("Q19 minutes with no movement before a driver no-show", q.noShowIdleMin, "idle", "0.5", "0.5");
    html += numField("Q19 minutes past the quoted pickup", q.arrivalSlipMin, "slip", "1", "1");
    html += numField("Q22 miles from the pin that count as far", q.farFromPinMi, "far", "0.1", "0.1");
    html += "</div>";
    html += "<p class='small'>Not simulated here: how operators are funded, discovery, payments, the tech stack, and where reviews are stored.</p>";
    html += "</section>";

    html += "<section class='card'><h2>Core rules</h2><p class='small'>Fixed. An operator cannot change these.</p><ul class='clean'>";
    Sim.coreRules.forEach(function (rule) {
      html += "<li><strong>" + esc(rule[0]) + ".</strong> " + esc(rule[1]) + "</li>";
    });
    html += "</ul></section>";

    html += "<section class='card'><h2>Published settings</h2><p class='small'>What riders and drivers can compare.</p><ul class='clean small'>";
    html += "<li>Region: " + esc(op.region) + ". Earnings floor: " + (op.earningsFloor == null ? "none" : money(op.earningsFloor)) + ".</li>";
    html += "<li>Engine: " + esc(op.engine) + ". Traffic feed: none.</li>";
    html += "<li>Grace window: " + op.graceSec + " seconds. k: " + op.k.toFixed(2) + ". Cushion placeholder: " + q.cushionPct + "%.</li>";
    html += "<li>Cancels before offline: " + op.cancelsBeforeOffline + ". Free wait: " + op.freeWaitMin + " min. Response window: " + op.responseWindowHours + " h.</li>";
    html += "<li>New-user reviews placeholder: " + q.newUserReviews + ".</li>";
    html += "<li>Automatic reviews: driver cancel " + onOff(op.autoReviewDriverCancel) + ", rider cancel " + onOff(op.autoReviewRiderCancel) + ", driver no-show " + onOff(op.autoReviewDriverNoShow) + ", rider no-show " + onOff(op.autoReviewRiderNoShow) + ". The automatic label itself stays.</li>";
    html += "</ul></section>";

    html += "<section class='card'><h2>Auto-tuning</h2>";
    html += "<p>Paid trips in this mockup: <strong>" + Sim.state.paidTrips + "</strong>. Only a real paid trip would count. These are simulated.</p>";
    html += "<p class='small'>Open question 15: how many completed paid trips are required is not set. Placeholder here: " + q.tuningTripsNeeded + ". Below it, defaults stay. A step is small and at most once a week. No step size is recorded.</p>";
    html += "<ul class='clean small'>";
    Sim.state.tuningLog.forEach(function (line) { html += "<li>" + esc(line) + "</li>"; });
    html += "</ul>";
    html += "<p class='small'>Cushion goal: the smallest percentage that does not make out-of-zone dropoffs get canceled more often than other rides. The percentage and the hard limits are not set. k stays inside 1.25 to 4 and would follow how bookings rise as a driver gets closer to the zone. This mockup does not invent that curve. Grace would sit just past how long drivers take to decline. The percentile is not set. Tuning the new-user count is deferred.</p>";
    html += "<button type='button' data-act='tune'>Simulate reaching the placeholder trip count</button>";
    html += "</section>";
    return html;
  }

  function onOff(v) { return v ? "on" : "off"; }

  function numField(label, value, key, min, step) {
    return "<label><span>" + label + "</span><input type='number' min='" + min + "' step='" + step + "' value='" + value + "' data-change='num' data-key='" + key + "'></label>";
  }

  function logHtml() {
    var html = "<section class='card'><h2>What just happened</h2><ul id='log' class='clean small'>";
    Sim.state.log.slice(0, 8).forEach(function (line) {
      html += "<li><span class='muted'>" + esc(Sim.clockLabel(line.t)) + "</span> " + esc(line.text) + "</li>";
    });
    html += "</ul></section>";
    return html;
  }

  function simTools() {
    var html = "<section class='card'><h2>Sim tools</h2><p class='small'>Not part of the product. Speed is at the top. 10× makes a 5-minute wait take 30 seconds. The clock pauses on a grace window so it cannot flash past the Decline button.</p>";
    html += "<label><span>Scenario</span><select id='scenario'><option value=''>Choose a setup</option>";
    Sim.scenarios.forEach(function (s) {
      html += "<option value='" + s.id + "'" + (Sim.state.scenarioId === s.id ? " selected" : "") + ">" + esc(s.label) + "</option>";
    });
    html += "</select></label><div class='row'><button type='button' class='primary' data-act='scenario'>Load scenario</button>";
    html += "<button type='button' data-act='jump' data-sec='30'>+30 sec</button>";
    html += "<button type='button' data-act='jump' data-sec='120'>+2 min</button>";
    html += "<button type='button' data-act='jump' data-sec='300'>+5 min</button>";
    html += "<button type='button' data-act='reset'>Reset mockup</button></div>";
    html += "<div class='row'><button type='button' data-act='nudge' data-miles='0.7'>Move the rider 0.7 mi off the pin</button><button type='button' data-act='nudge' data-miles='0'>Put the rider on the pin</button></div>";
    html += "<p class='small'><a href='TESTING.md'>Testing checklist</a> · <a href='https://github.com/dustonstafford/open-rideshare/blob/main/docs/design/PRICING.md'>Pricing note</a> · <a href='https://github.com/dustonstafford/open-rideshare/blob/main/docs/design/RETURN_HOLD.md'>Return hold</a></p>";
    html += "</section>";
    return html;
  }

  function renderHeader() {
    var s = Sim.state;
    var speeds = [1, 10, 60];
    var html = "<h1>Open Rideshare mockup</h1><p>Rider, driver, and operator. Disposable.</p><div class='row'>";
    ["rider", "driver", "operator"].forEach(function (role) {
      html += "<button type='button' class='grow' data-act='role' data-role='" + role + "' aria-pressed='" + (s.role === role) + "'>" + role.charAt(0).toUpperCase() + role.slice(1) + "</button>";
    });
    html += "</div><div class='row' style='margin-top:6px'><strong id='clock'>" + esc(Sim.clockLabel()) + "</strong>";
    speeds.forEach(function (n) {
      html += "<button type='button' data-act='speed' data-speed='" + n + "' aria-pressed='" + (s.speed === n) + "'>" + n + "×</button>";
    });
    html += "<button type='button' data-act='pause' aria-pressed='" + s.paused + "'>" + (s.paused ? "Paused" : "Pause") + "</button></div>";
    document.getElementById("top").innerHTML = html;
  }

  function renderPanel() {
    var html = banner() + promptCard() + pauseCard();
    if (Sim.state.role === "rider") html += riderPanel();
    else if (Sim.state.role === "driver") html += driverPanel();
    else html += operatorPanel();
    html += logHtml() + simTools();
    document.getElementById("panel").innerHTML = html;
  }

  function signature() {
    var s = Sim.state;
    var rideSig = s.rides.map(function (r) {
      return r.id + r.status + r.endReason + (r.mutualFrom || "") + (r.rated.jordan ? "j" : "") + (r.rated.alex ? "a" : "") + (r.returnDropped || 0);
    }).join(",");
    var revSig = s.reviews.map(function (r) { return r.id + r.status + (r.removed ? "x" : "") + (r.counts ? "c" : ""); }).join(",");
    var a = Sim.driver("alex");
    return [
      s.role, s.paused, s.pauseReason, s.prompt && s.prompt.kind, s.scenarioId, rideSig, revSig,
      s.listAt, s.log[0] && s.log[0].text, s.cancelStreak, a.online, a.hidden, a.headingHome, a.clockOff,
      s.driveMode, s.q.emptyPerMinute, s.q.separateEmptyRate, s.op.k, pickMode, s.paidTrips
    ].join("~");
  }

  function patch() {
    var clock = document.getElementById("clock");
    if (clock) clock.textContent = Sim.clockLabel();
    var hold = document.getElementById("holdbox");
    var serving = Sim.servingRide("alex") || Sim.riderRide("jordan");
    if (hold && serving && serving.hold) hold.innerHTML = holdInner(serving);
    var grace = document.getElementById("gracecount");
    var incoming = Sim.incomingRide("alex");
    if (grace && incoming && incoming.status === "grace") {
      var left = Math.max(0, incoming.graceEndsAt - Sim.state.t);
      grace.textContent = "Grace window: " + Math.ceil(left) + " sim-seconds left" + (Sim.state.paused ? " (clock paused)" : "") + ".";
    }
    var wait = document.getElementById("waitcount");
    var waiting = Sim.state.rides.filter(function (r) { return r.status === "waiting"; })[0];
    if (wait && waiting) {
      var remain = waiting.arrivedAt + Sim.state.op.freeWaitMin * 60 - Sim.state.t;
      wait.textContent = remain > 0 ? "Free wait: " + mins(remain / 60) + " left. Stay at the pickup." : "The free wait is over.";
    }
    var refresh = document.getElementById("refreshline");
    if (refresh) {
      var age = Math.max(0, 30 - (Sim.state.t - Sim.state.listAt));
      refresh.textContent = "List refreshes in " + Math.ceil(age) + " sec. A tap re-checks the price.";
    }
    var ratein = document.getElementById("ratein");
    var alex = Sim.driver("alex");
    if (ratein && alex.pending) ratein.textContent = "New rates go live in " + Math.max(0, Math.ceil(alex.pending.at - Sim.state.t)) + " sim-seconds. A booked ride keeps its price.";
    var off = document.getElementById("offlinein");
    if (off && alex.offlineAt != null) off.textContent = "Offline in " + Math.max(0, Math.ceil(alex.offlineAt - Sim.state.t)) + " sim-seconds.";
    var approach = document.getElementById("approach");
    var enroute = Sim.state.rides.filter(function (r) { return r.status === "toPickup" || r.status === "chainWait"; })[0];
    if (approach && enroute) {
      var d = Sim.driver(enroute.driverId);
      var point = Sim.chosenPoint(enroute);
      approach.textContent = "Chosen point: " + (enroute.chosen === "live" ? "rider's live location" : "pickup pin") + ". " + mi(Fare.haversineMiles(d.pos, point)) + " mi away.";
    }
    var prog = document.getElementById("progressline");
    var trip = Sim.state.rides.filter(function (r) { return r.status === "onTrip"; })[0];
    if (prog && trip) prog.textContent = "Driven " + mi(trip.milesDriven) + " mi so far.";
  }

  function syncMap() {
    if (!map) return;
    layers.clearLayers();
    var s = Sim.state;
    var trip = s.trip;
    var pickup = L.marker([trip.pickup.lat, trip.pickup.lng]).bindTooltip("Pickup");
    var drop = L.marker([trip.dropoff.lat, trip.dropoff.lng]).bindTooltip("Dropoff");
    if (s.role === "rider") {
      var active = Sim.riderRide("jordan");
      if (!active || active.status === "toPickup" || active.status === "waiting" || active.status === "grace" || active.status === "chainWait") {
        pickup.addTo(layers);
        drop.addTo(layers);
      } else {
        pickup.addTo(layers);
        drop.addTo(layers);
      }
      if (active && (active.status === "toPickup" || active.status === "grace" || active.status === "chainWait" || active.status === "waiting")) {
        var d = Sim.driver(active.driverId);
        L.marker([d.pos.lat, d.pos.lng]).bindTooltip(d.name).addTo(layers);
        L.circleMarker([active.riderLive.lat, active.riderLive.lng], { radius: 7, color: "#1d4e89" }).bindTooltip("You").addTo(layers);
      }
    } else if (s.role === "driver") {
      var a = Sim.driver("alex");
      L.marker([a.pos.lat, a.pos.lng]).bindTooltip("Alex").addTo(layers);
      L.circle([a.zone.center.lat, a.zone.center.lng], {
        radius: a.zone.radius * 1609.344,
        color: "#0f6e56",
        weight: 1,
        fillOpacity: 0.08,
      }).addTo(layers);
      if (a.home) L.circleMarker([a.home.lat, a.home.lng], { radius: 6, color: "#8a4b08" }).bindTooltip("Home (not shown to riders)").addTo(layers);
      var ride = Sim.servingRide("alex") || Sim.incomingRide("alex");
      if (ride) {
        L.marker([ride.pickup.lat, ride.pickup.lng]).bindTooltip("Pickup pin").addTo(layers);
        L.marker([ride.dropoff.lat, ride.dropoff.lng]).bindTooltip("Dropoff").addTo(layers);
        if (ride.status === "grace" || ride.status === "toPickup" || ride.status === "chainWait" || ride.status === "waiting") {
          L.circleMarker([ride.riderLive.lat, ride.riderLive.lng], { radius: 7, color: "#1d4e89" }).bindTooltip("Rider").addTo(layers);
        }
        if (ride.status === "return" && ride.hold && ride.hold.target) {
          var t = ride.hold.target;
          if (t.kind === "zone") {
            L.circle([t.center.lat, t.center.lng], { radius: (t.radius + ride.hold.startDist) * 1609.344, color: "#1d4e89", dashArray: "4 6", weight: 1, fillOpacity: 0 }).addTo(layers);
          } else if (t.home) {
            L.circle([t.home.lat, t.home.lng], { radius: Math.max(30, ride.hold.startDist * 1609.344), color: "#1d4e89", dashArray: "4 6", weight: 1, fillOpacity: 0 }).addTo(layers);
          }
        }
      } else {
        pickup.addTo(layers);
        drop.addTo(layers);
      }
    } else {
      pickup.addTo(layers);
      drop.addTo(layers);
    }
  }

  function savePrefs() {
    try { localStorage.setItem("open-rideshare-throwaway-mockup", JSON.stringify(Sim.exportPrefs())); } catch (e) {}
  }

  function rideFrom(el) {
    if (el && el.dataset && el.dataset.ride) return Sim.findRide(Number(el.dataset.ride));
    if (Sim.state.role === "driver") return Sim.servingRide("alex") || Sim.incomingRide("alex") || Sim.state.rides[0];
    return Sim.riderRide("jordan") || Sim.state.rides.filter(function (r) { return r.riderId === "jordan"; })[0];
  }

  function handle(el) {
    var act = el.dataset.act;
    var s = Sim.state;
    if (act === "role") s.role = el.dataset.role;
    else if (act === "speed") s.speed = Number(el.dataset.speed);
    else if (act === "pause") {
      s.paused = !s.paused;
      if (!s.paused) s.pauseReason = "";
    } else if (act === "run") {
      s.paused = false;
      s.pauseReason = "";
    } else if (act === "pick") {
      pickMode = el.dataset.which;
      Sim.log("Tap the map to set the " + pickMode + ".");
    } else if (act === "book") {
      var res = Sim.book(el.dataset.id);
      if (res.error) Sim.log(res.error);
    } else if (act === "confirm-price") Sim.confirmBook();
    else if (act === "dismiss-prompt") s.prompt = null;
    else if (act === "confirm-forfeit") Sim.confirmForfeit();
    else if (act === "decline") {
      var g = rideFrom(el);
      if (g) Sim.driverCancel(g);
    } else if (act === "grace-end") Sim.letGraceEnd();
    else if (act === "cancel-rider") {
      var rr = rideFrom(el);
      if (rr) Sim.riderCancel(rr);
    } else if (act === "cancel-driver") {
      var dr = rideFrom(el);
      if (dr) Sim.driverCancel(dr);
    } else if (act === "mutual") {
      var mr = rideFrom(el);
      if (mr) Sim.proposeMutual(mr, youId());
    } else if (act === "arrived") {
      var ar = rideFrom(el);
      if (ar) {
        var got = Sim.arrive(ar);
        if (got.error) Sim.log(got.error);
      }
    } else if (act === "start") {
      var st = rideFrom(el);
      if (st) {
        var started = Sim.startTrip(st);
        if (started.error) Sim.log(started.error);
      }
    } else if (act === "noshow") {
      var ns = rideFrom(el);
      if (ns) {
        var marked = Sim.riderNoShow(ns);
        if (marked.error) Sim.log(marked.error);
      }
    } else if (act === "leave") {
      var lv = rideFrom(el);
      if (lv) Sim.leaveWait(lv);
    } else if (act === "drive") s.driveMode = el.dataset.mode;
    else if (act === "choose") {
      var ch = rideFrom(el);
      if (ch) {
        ch.chosen = el.dataset.which;
        s.chosen = el.dataset.which;
        Sim.log("You chose the " + (ch.chosen === "live" ? "rider's live location" : "pickup pin") + ". Arrived counts there.");
      }
    } else if (act === "online") Sim.goOnline();
    else if (act === "offline") Sim.requestOffline();
    else if (act === "hybrid") Sim.setHybrid(!Sim.driver("alex").hidden);
    else if (act === "save-rates") {
      var minRaw = document.getElementById("minfare").value;
      var emptyEl = document.getElementById("emptymile");
      Sim.saveRates({
        perMile: document.getElementById("permile").value,
        perMinute: document.getElementById("permin").value,
        minimumFare: minRaw === "" ? null : minRaw,
        emptyPerMile: emptyEl ? emptyEl.value : document.getElementById("permile").value,
      });
      Sim.driver("alex").formPerMile = null;
    }     else if (act === "use-suggest") {
      Sim.driver("alex").formPerMile = Fare.trueCostPerMile(Sim.driver("alex").cost).suggested;
      Sim.log("Suggestion is in the per-mile box. It is not saved until you tap Save rates. It is not a rate the project ships.");
    } else if (act === "skip") Sim.skipToDropoff();
    else if (act === "chain") chainAtDropoff();
    else if (act === "chain-here") chainHere();
    else if (act === "request") requestFrom(el.dataset.id);
    else if (act === "rebook") rebook();
    else if (act === "star") draftStars = Number(el.dataset.stars);
    else if (act === "reason") draftReason = el.dataset.reason;
    else if (act === "send-rate") {
      var ride = rideFrom(el);
      if (ride) {
        var sent = Sim.rate(ride.id, youId(), draftStars, draftReason || "Other");
        if (sent.error) Sim.log(sent.error);
      }
    } else if (act === "respond") Sim.respond(Number(el.dataset.id), el.dataset.response);
    else if (act === "glitch") Sim.respond(Number(el.dataset.id), "glitch");
    else if (act === "end-window") Sim.endResponseWindows();
    else if (act === "dispute") Sim.log("Open question 21: no dispute process is specified. This mockup only notes that GPS can drift and a pin can be wrong.");
    else if (act === "safety") Sim.log("Open question 23: a safety report is not a star rating. This mockup does not send it anywhere.");
    else if (act === "jump") Sim.jump(Number(el.dataset.sec));
    else if (act === "nudge") {
      s.riderOffset = Number(el.dataset.miles);
      s.rides.forEach(function (r) {
        if (r.status === "grace" || r.status === "toPickup" || r.status === "waiting" || r.status === "chainWait") {
          r.riderLive = s.riderOffset ? Fare.destination(r.pickup, s.riderOffset, 90) : { lat: r.pickup.lat, lng: r.pickup.lng };
        }
      });
      Sim.log(s.riderOffset ? "The rider moved " + s.riderOffset + " miles off the pin. Open question 22." : "The rider is back on the pin.");
    } else if (act === "scenario") {
      var sel = document.getElementById("scenario");
      if (sel && sel.value) Sim.loadScenario(sel.value);
    } else if (act === "reset") {
      try { localStorage.removeItem("open-rideshare-throwaway-mockup"); } catch (e) {}
      Sim.reset();
      pickMode = null;
    } else if (act === "tune") {
      s.paidTrips = s.q.tuningTripsNeeded;
      s.tuningLog.unshift("Simulated week: the placeholder trip count was reached. No cancel-rate gap was supplied, so the cushion stays. k stays put because this mockup has no booking curve to fit. A real step would be small, inside the bounds, at most once a week, and published.");
    }
    savePrefs();
    render();
  }

  function chainAtDropoff() {
    var ride = Sim.servingRide("alex");
    if (!ride) return;
    var pickup = { lat: ride.dropoff.lat, lng: ride.dropoff.lng, name: "At the coming dropoff" };
    var drop = Fare.destination(ride.dropoff, 1, 40);
    drop.name = "One mile on";
    var res = Sim.book("alex", { riderId: "riley", pickup: pickup, dropoff: drop, force: true, confirmed: true, allowSecond: true });
    if (res.error) Sim.log(res.error);
  }

  function chainHere() {
    var a = Sim.driver("alex");
    var pickup = Fare.destination(a.pos, 0.25, 80);
    pickup.name = "Near Alex now";
    var drop = Fare.destination(a.pos, 1.2, 20);
    drop.name = "A short hop";
    var res = Sim.book("alex", { riderId: "riley", pickup: pickup, dropoff: drop, force: true, confirmed: true, allowSecond: true });
    if (res.error) Sim.log(res.error);
  }

  function requestFrom(id) {
    var who = Sim.rider(id);
    var why = Sim.explainOffer(Sim.driver("alex"), who, Sim.state.trip.pickup, Sim.state.trip.dropoff);
    if (why) {
      Sim.log(who.name + " is not offered this trip. " + why);
      return;
    }
    var res = Sim.book("alex", { riderId: id, force: true, confirmed: true });
    if (res.error) Sim.log(res.error);
  }

  function rebook() {
    Sim.refreshList(true);
    var best = Sim.bestMatch(Sim.state.list);
    if (!best) {
      Sim.log("No other driver fits the filters.");
      return;
    }
    var res = Sim.book(best.id, { confirmed: true });
    if (res.error) Sim.log(res.error);
    else Sim.log("Rebooked " + Sim.driver(best.id).name + " at " + money(res.quote.total) + ".");
  }

  function onChange(el) {
    var key = el.dataset.change;
    var s = Sim.state;
    var a = Sim.driver("alex");
    var j = Sim.rider("jordan");
    if (key === "sort") j.sort = el.value;
    else if (key === "maxwait") j.maxWaitMin = Number(el.value) || 1;
    else if (key === "rmin") j.minStars = el.value === "" ? null : Number(el.value);
    else if (key === "newdrivers") j.acceptNewDrivers = el.checked;
    else if (key === "q16") s.q.emptyPerMinute = el.checked;
    else if (key === "q14") s.q.separateEmptyRate = el.checked;
    else if (key === "q11") s.q.riderGrace = el.checked;
    else if (key === "q24") s.q.showDeclineRate = el.checked;
    else if (key === "pickup" || key === "dropoff") {
      if (el.value) s.trip[key] = Data.pt(el.value);
    }     else if (key === "zone") {
      if (el.value) {
        var zp = Data.pt(el.value);
        a.zone.center = zp;
        a.zone.name = zp.name;
      }
    } else if (key === "radius") a.zone.radius = Number(el.value) || 1;
    else if (key === "home") {
      if (el.value === "keep") return;
      a.home = el.value ? Data.pt(el.value) : null;
      if (!a.home) {
        a.headingHome = false;
        a.clockOff = null;
      }
    }
    else if (key === "heading") {
      if (el.checked && !a.home) {
        Sim.log("Set a home address first. Heading home did not turn on.");
        el.checked = false;
      } else a.headingHome = el.checked;
    } else if (key === "clock") {
      if (!el.value) a.clockOff = null;
      else if (!a.home) {
        Sim.log("Set a home address first. Clock-off needs it, and does not share it with the rider.");
        el.value = "";
      } else {
        var bits = el.value.split(":");
        a.clockOff = Number(bits[0]) * 60 + Number(bits[1]);
      }
    } else if (key === "chain") a.chaining = el.checked;
    else if (key === "chainradius") a.chainRadius = Number(el.value) || 1;
    else if (key === "dmin") a.minStars = el.value === "" ? null : Number(el.value);
    else if (key === "newriders") a.acceptNewRiders = el.checked;
    else if (key === "region") s.op.region = el.value;
    else if (key === "floor") s.op.earningsFloor = el.value === "" ? null : Number(el.value);
    else if (key === "engine") s.op.engine = el.value;
    else if (key === "check") s.op.checks[el.dataset.key] = el.checked;
    else if (key === "flag") s.op[el.dataset.key] = el.checked;
    else if (key === "resale") a.cost.useResale = el.checked;
    else if (key === "cost") updateCost(el);
    else if (key === "num") updateNum(el);
    if (key === "sort" || key === "maxwait" || key === "rmin" || key === "newdrivers" || key === "q16" || key === "q14" || key === "pickup" || key === "dropoff" || key === "zone" || key === "radius" || key === "home" || key === "heading" || key === "clock" || key === "chain" || key === "chainradius" || key === "dmin" || key === "newriders" || key === "floor") {
      Sim.refreshList(true);
    }
    savePrefs();
    render();
  }

  function updateCost(el) {
    var mapKey = {
      "c-car": "carPrice",
      "c-life": "lifetimeMiles",
      "c-fuel": "fuelPrice",
      "c-mpg": "mpg",
      "c-maint": "maintenancePerMile",
      "c-fixed": "yearlyFixed",
      "c-year": "yearlyMiles",
      "c-want": "earningsWanted",
    };
    var field = mapKey[el.dataset.key];
    if (field) Sim.driver("alex").cost[field] = Number(el.value) || 0;
  }

  function updateNum(el) {
    var key = el.dataset.key;
    var n = Number(el.value);
    var op = Sim.state.op;
    var q = Sim.state.q;
    if (key === "cancels") op.cancelsBeforeOffline = Math.max(1, Math.round(n || 1));
    else if (key === "wait") op.freeWaitMin = Math.max(0, n || 0);
    else if (key === "window") op.responseWindowHours = Math.max(0, n || 0);
    else if (key === "grace") {
      if (n < 15 || n > 90) Sim.log("Placeholder bounds in this mockup are 15 to 90 seconds. The real bounds are not set.");
      op.graceSec = Fare.clamp(n || 45, 15, 90);
    } else if (key === "newcount") q.newUserReviews = Fare.clamp(Math.round(n || 1), 1, 20);
    else if (key === "idle") q.noShowIdleMin = Math.max(0.5, n || 2);
    else if (key === "slip") q.arrivalSlipMin = Math.max(1, n || 8);
    else if (key === "far") q.farFromPinMi = Math.max(0.1, n || 0.5);
  }

  function render() {
    renderHeader();
    renderPanel();
    syncMap();
    patch();
    lastSig = signature();
  }

  function loop(now) {
    var dt = lastFrame ? (now - lastFrame) / 1000 : 0;
    lastFrame = now;
    if (dt > 0.25) dt = 0.25;
    if (!Sim.state.paused && dt > 0) Sim.advance(dt * Sim.state.speed);
    var typing = document.activeElement && (document.activeElement.tagName === "INPUT" || document.activeElement.tagName === "TEXTAREA" || document.activeElement.tagName === "SELECT");
    var sig = signature();
    if (sig !== lastSig && !typing) render();
    else {
      patch();
      syncMap();
    }
    requestAnimationFrame(loop);
  }

  function boot() {
    try {
      var raw = localStorage.getItem("open-rideshare-throwaway-mockup");
      if (raw) Sim.importPrefs(JSON.parse(raw));
    } catch (e) {}
    var mapEl = document.getElementById("map");
    if (window.L) {
      delete L.Icon.Default.prototype._getIconUrl;
      L.Icon.Default.mergeOptions({
        iconRetinaUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png",
        iconUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png",
        shadowUrl: "https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png",
      });
      map = L.map(mapEl, { zoomControl: true }).setView([32.75, -117.18], 11);
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 18,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      }).addTo(map);
      layers = L.layerGroup().addTo(map);
      map.on("click", function (e) {
        if (!pickMode) return;
        var point = { lat: e.latlng.lat, lng: e.latlng.lng, name: "Dropped pin" };
        if (pickMode === "pickup" || pickMode === "dropoff") Sim.state.trip[pickMode] = point;
        else if (pickMode === "zone") {
          Sim.driver("alex").zone.center = point;
          Sim.driver("alex").zone.name = "Dropped pin";
        } else if (pickMode === "home") {
          point.name = "Dropped home pin";
          Sim.driver("alex").home = point;
        }
        pickMode = null;
        Sim.refreshList(true);
        Sim.log("Pin set. Open question 20 still applies to a home pin: riders are not shown it.");
        render();
      });
    } else {
      mapEl.innerHTML = "<p class='mapnote'>The map library did not load. Quotes still use the simulated miles.</p>";
    }
    document.body.addEventListener("click", function (e) {
      var el = e.target.closest("[data-act]");
      if (!el) return;
      handle(el);
    });
    document.body.addEventListener("change", function (e) {
      if (e.target.dataset && e.target.dataset.change) onChange(e.target);
    });
    document.body.addEventListener("input", function (e) {
      var el = e.target;
      if (!el.dataset || !el.dataset.liveinput) return;
      if (el.dataset.liveinput === "k") {
        Sim.state.op.k = Fare.clamp(Number(el.value), 1.25, 4);
        var lab = document.getElementById("klabel");
        if (lab) lab.textContent = "Partial-pay exponent k = " + Sim.state.op.k.toFixed(2) + " (allowed 1.25 to 4)";
      }
      if (el.dataset.liveinput === "cushion") {
        Sim.state.q.cushionPct = Fare.clamp(Number(el.value), 0, 80);
      }
      savePrefs();
      patch();
    });
    render();
    requestAnimationFrame(loop);
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
