# Google Maps — the one switch

The maps work. The route line needs one API switched on in Google Cloud, and
that is the whole of it.

## What works right now

| Thing                                              | Needs                      | Status                            |
| -------------------------------------------------- | -------------------------- | --------------------------------- |
| The map on the website                             | Maps JavaScript API        | ✅ works                          |
| The pins, the uncertainty circle, the map bounds   | Maps JavaScript API        | ✅ works                          |
| The map on the phone (native build)                | Maps SDK for Android / iOS | ✅ once the native key is written |
| The map on the phone (Expo web build)              | Maps JavaScript API        | ✅ works                          |
| **Open in Google Maps** — the turn-by-turn handoff | nothing at all             | ✅ works                          |
| The route drawn on the map, and the step-by-step   | **Routes API**             | ❌ needs one switch               |

The handoff is the button that matters on the day: it hands the route to the
Google Maps app, which knows where the customer is without being told, and it
needs no API at all. It works on the web and on the phone, and it carries the
right travel mode with it — car, boda-boda or on foot.

## The one switch

In the Google Cloud console, for the project that owns the key:

1. **APIs & Services → Library**
2. Search for **Routes API**
3. Click **Enable**
4. Wait a minute or two for it to propagate

That is the whole fix. As soon as it is enabled:

- the website draws the route on the embedded map, with the distance, the time
  and the turn-by-turn steps;
- the server route starts working too, for the phone.

## Why the old API does not come back

Google has closed the legacy **Directions API** to projects that have not
migrated. A project that has not migrated is answered with:

> You're calling a legacy API, which is not enabled for your project. To get
> newer features and more functionality, switch to the Places API (New) or
> Routes API.

The same is true of the JavaScript API's own Directions service, which is now
backed by the Routes API — so it answers `REQUEST_DENIED: The webpage is not
allowed to use the directions service` until the Routes API is on.

Nothing in this codebase calls the legacy API any more. `convex/lib/maps/google.ts`
speaks to the Routes API v2, and the browser speaks to the Maps JavaScript API.

## If the map itself is grey

A grey grid that says the map is not authorised means the **key** is the
problem, not the API:

- **On the phone** — the native SDK reads the key out of the Android manifest
  and the iOS `Info.plist`. The `react-native-maps` config plugin writes both
  at build time from `EXPO_PUBLIC_GOOGLE_MAPS_API_KEY`; see
  `apps/mobile/app.config.ts`. A build made without that key has no key in the
  manifest at all.
- **On the web** — the key is in `NEXT_PUBLIC_GOOGLE_MAPS_API_KEY` in
  `apps/web/.env.local`.

## The three travel modes

| Mode      | In the Maps app | Where a route is computed |
| --------- | --------------- | ------------------------- |
| Car       | `driving`       | a traffic-aware drive     |
| Boda-boda | `two_wheeler`   | a traffic-aware drive     |
| On foot   | `walking`       | a walking route           |

Google has no motorcycle mode in the APIs that compute a route, but it has one
in the URL the customer opens in the Maps app — which is where the customer
actually travels by it. The mapping lives in one place,
`packages/shared/src/constants/uganda.ts`, so the website and the phone cannot
disagree about it.

## The address, and the pin that is only nearly right

The exact address of a listing is never sent to a browser that is not entitled to
it. The decision is made on the server, in `convex/maps.ts`, and the browser is
only ever told which point it may draw:

| The viewer                                               | What the map shows                                           |
| -------------------------------------------------------- | ------------------------------------------------------------ |
| A customer whose viewing the agent has confirmed         | The true address, and the true pin                           |
| Everybody else, including a customer who has just booked | An approximate pin, and the circle showing how far it may be |

The approximate pin is not a secret that leaked — it is a point the backend has
deliberately moved a few hundred metres from the truth, and it is the same
point every time, so it says nothing about where the property really is. The
circle around it is the point being honest about its own imprecision.

The booking journey shows the map as soon as the customer holds a reference, so
the pin and the circle are visible before the agent confirms; the exact address
arrives with the confirmation. Nothing the browser does can widen that, because
the browser never receives the true address in the first place.

## Checking it

```bash
# The key, and whether the project may use the Routes API.
curl -s -X POST "https://routes.googleapis.com/directions/v2:computeRoutes" \
  -H "Content-Type: application/json" \
  -H "X-Goog-Api-Key: $GOOGLE_MAPS_SERVER_KEY" \
  -H "X-Goog-FieldMask: routes.distanceMeters,routes.duration" \
  -d '{"origin":{"location":{"latLng":{"latitude":0.3476,"longitude":32.5825}}},"destination":{"location":{"latLng":{"latitude":0.355,"longitude":32.6}}},"travelMode":"DRIVE"}'
```

`200` with a route means the switch is on. `403 PERMISSION_DENIED` means it is
not — or the key may not use it.
