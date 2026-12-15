# Click-through

Open the mockup, then walk these in order. Speeds: use 1× or 10× when you want to watch a countdown, and 60× or the +2 min / +5 min buttons when you do not. The grace window pauses the clock until you Decline, let it end, or tap Run the clock.

Turn **Charge empty drives per minute** off for the dollar figures below. It is the open-question 16 switch, on the rider trip card and under Operator.

## Extra distance

Loading a scenario puts the sample people back and clears the star filter, so the setup stays on the list. Sort and maximum wait stay as you set them.

1. Sim tools → **Extra distance: 8 miles out, dropoff 10** → Load scenario.
2. Rider. On Alex's card, read start **8.00** mi, dropoff **10.00** mi, extra **2.00** mi, return **$2.00**. His per-mile rate in this setup is $1.00.
3. Book Alex. The total locks.
4. Driver. The grace card is up and the clock is paused. Decline. The log says no charge and no stars. The cancel streak stays 0.
5. Load the same scenario again. Book Alex. Let the grace window end.
6. **Sim tool: skip to the dropoff.** A return hold opens for $2.00.
7. Drive the return. Mile p climbs. At k = 2, halfway (p about 0.50) pays about **25%** of the $2.00 mile part, about **$0.50**. The line shows p and p to the power k.
8. Drive away. p does not fall. The closest point stays.
9. Operator. Move k. The payout changes. The held $2.00 does not. The slider stops at 1.25 and at 4.

## No return, and a full return

1. Load **Started inside the zone**. Start is 0. The extra is the whole way back to the edge, about 3 miles.
2. Load **Dropoff is closer than the start**. The return is $0.00.

## Heading home and clock-off

1. Load **Heading home, no clock-off**. The quote target says home. Clock-off stays off. On Driver, turn heading home off and look at Jordan's trip: the zone return is $0. The home address is on the driver map only.
2. Load **Clock-off blocks a late return home**. Alex is not offered the La Jolla trip. Heading home stays off.
3. Load **Heading home and clock-off together**. The quote target is home, and the late trip is still withheld. The two switches are separate.

## The list

1. Reset mockup. Stay on Rider. Pickup Hillcrest, dropoff the airport.
2. Maya, Sam, Priya, and Luis are listed. Alex is not, until he goes online. Each card shows per mile, per minute, the pickup drive, and any return.
3. Sam is marked new. Turn **Accept new drivers** off. Sam disappears. Turn it on. Set minimum stars to 4.8. Luis (4.60) disappears. Sam still shows, because a new driver bypasses the star minimum.
4. Best Match shows a fare and a pickup time.
5. Priya's card says she is finishing a ride, and the pickup time includes that wait.
6. There is no acceptance rate on any card.

## Price delay and the tap check

1. Driver → Go online. Set a new per-mile rate and **Save rates**.
2. Rider. The list keeps the old total until it refreshes (about 30 sim-seconds; at 10× that is 3 real seconds, or tap +30 sec).
3. Tap Book on Alex before the refresh. The page shows the new price and waits. Confirm. That new total locks. The booked ride does not pick up a later rate change.

## Cancels and offline

1. Load **A rider is auto-accepted**. Let the grace window end, then Cancel ride. The log says: 1 more cancel and you'll be put offline. You are still online.
2. Do not load the scenario again. Sample request → Riley. Let the window end. Cancel ride again. You are offline.
3. Go online. It works immediately. There is no lockout timer.

## Driver no-show

1. Reset. Rider: set pickup to Ocean Beach so Alex is not already there. Driver: Go online. Sample request → Riley. Let the grace window end.
2. Do not drive. Tap +2 min (the placeholder is 2 minutes). The rider pays nothing. Alex is offline. An automatic 1-star says he didn't come to the pickup.
3. Rider: Rebook next best. It is one tap.
4. On the automatic review, tap Decline. It still counts. **Sim tool: recorded GPS outage** removes it.

## Rider no-show

1. Go online, take a request, and Drive to the pickup. Arrived stays refused until you are on the chosen point. Then it works.
2. Mark no-show during the wait. It is refused.
3. Leave the pickup. The rider pays nothing.
4. Do it again, stay, and tap +5 min. Mark no-show. The charge is the pickup empty drive only, not the trip fare, and there is no wait fee.
5. **Move the rider 0.7 mi off the pin.** The card asks the rider to confirm a new pin. You can still choose the pin or the live location. Arrived counts at the one you chose.

## Cancel together

1. Before anyone is in the car: Rider taps Cancel together. The ride stays. Driver taps Accept cancel together. Pay is $0. There is no review.
2. On another ride, get in the car, Drive to the dropoff for a bit, then cancel together. Pay is the miles and minutes so far, at the driver's rates. There is no return.

## Chaining and a booking during the return

1. Book Alex on the extra-distance scenario and let the grace window end. Get in the car (Arrived, then I'm in the car, or skip is too far — skip jumps to the dropoff). Easier path: Drive to the pickup, Arrived, I'm in the car.
2. Turn chaining on and set the radius to 5 miles. Tap **Sim tool: a rider at the dropoff books next**. The first rider's return comes off. The rest of that quote stays. The next rider pays the empty drive from the dropoff.
3. Load **Jump to a return hold**. Drive the return partway. Tap **Sim tool: a rider books you here**. The log shows what the booking point earned and what was released. The new ride opens a grace window.

## Ratings

1. After a cancel outside the grace window, the rider sends stars and a reason.
2. Driver: Decline. The review stays, with both sides, and the star average does not move. N/A does the same.
3. Send another, then **Sim tool: treat the window as ended**. Silence counts, and the stars move the average.
4. An automatic 1-star still counts after Decline. Only the GPS-outage sim tool removes it.

## Operator

1. The page is four groups: legal and local rules, personal choices (read-only), market tuning, and core rules (no knobs).
2. Published settings repeats the numbers a rider or driver could compare.
3. Auto-tuning states the goals and says the trip count, the step, and the cushion limits are not set. **Simulate reaching the placeholder trip count** does not invent a booking curve.
4. Flip the open-question switches. The next quote follows Q16 and Q14. Q14 adds an empty-drive per-mile box on the driver rate card.

## Map

1. After booking, and before the ride starts, the rider map shows that driver moving. Home is not on the rider map.
2. After I'm in the car, that live dot is gone.
3. The driver map shows the zone, home, and during a return the ring they have to reach.
