# MindCare demo walkthrough

This walkthrough uses one patient in Almaty with a 500 m Home SafeZone, two
approved family links, and one approved doctor link. The seeded history is
deliberately coherent: seven acknowledged exits, three unanswered escalations,
one SOS, and two offline incidents over the last 30 days.

## Start the demo

From the repository root, install dependencies and start the local services as
usual. The backend needs a valid packages/backend/.env (including database,
Redis, and JWT settings); use the existing .env.example as the starting point.

```bash
cd packages/backend
docker compose up -d
npm run prisma:deploy
npx prisma db seed

# In a second terminal, from the repository root:
npm run backend

# In a third terminal, from the repository root:
npm run mobile
```

For a physical Expo device, set EXPO_PUBLIC_API_URL in the mobile environment
to the backend machine's LAN address (for example, http://192.168.1.50:3000),
then restart Expo. localhost only works when the app and backend are on the
same host or emulator configuration.

The seed is idempotent: each run replaces only the four named demo accounts and
all of their dependent demo data. It prints the exact account details and the
patient profile ID at the end.

## Demo accounts and login

The app uses phone OTP, not email login. On a non-production backend, request a
fresh code and enter 123456 for each account.

| Role                       | Account            | Phone        |
| -------------------------- | ------------------ | ------------ |
| Patient                    | Aigul Sarsembayeva | +77015550101 |
| Primary family caregiver   | Murat Sarsembayev  | +77015550102 |
| Secondary family caregiver | Dana Sarsembayeva  | +77015550103 |
| Doctor                     | Dr. Elena Volkova  | +77015550104 |

For each role, select Send code, then enter the six-digit development OTP. In
production, use the SMS-delivered OTP instead. The seed resets any stored
OTP/session tokens, so requesting a fresh code is expected.

## Live presentation sequence

1. **Start with the doctor view.** Log in as Dr. Elena Volkova. The doctor
   dashboard contains Aigul as an approved patient and displays her manual
   MODERATE risk. Open her summary and select the 30-day window: it shows 10
   SafeZone exits, 3 escalations, 1 SOS, and 2 offline events. This gives the
   audience the care context before showing mechanics.

2. **Show the family view.** Sign in as Murat Sarsembayev. The map starts at
   Aigul's active Home SafeZone in central Almaty (43.238949, 76.889709),
   radius 500 m. Open the activity/notification history to show the recent
   escalation trail. Murat is the primary caregiver because his approved link
   is the earliest one; Dana is an approved secondary caregiver.

3. **Demonstrate a benign exit.** Sign in on the patient device as Aigul and
   send a location point more than 500 m from Home. Keep the point outside
   through the Level 1 check (normally five minutes; two minutes at night).
   The patient receives the soft **Everything okay?** check-in. Tap **I'm
   okay**. Return to the family account and show the acknowledgment in the
   activity history; Level 2 is cancelled, so no full-circle escalation occurs.

4. **Demonstrate an unanswered exit.** Send another outside point and leave it
   outside. After the Level 1 check, do not answer the patient prompt. The
   primary caregiver receives the Level 1 alert. Wait the Level 2 interval
   (normally another 15 minutes; two minutes for the night-mode path) and show
   the SafeZone Escalation notification arriving for the approved care circle.

5. **Finish with the research view.** Obtain a doctor access token via the
   normal OTP login and add the doctor user ID printed by the seed to
   ANALYTICS_ADMIN_USER_IDS in packages/backend/.env, then restart the backend.
   Format the aggregate endpoint with jq:

   ```bash
   curl -s http://localhost:3000/analytics/overview?days=30 \
     -H "Authorization: Bearer $DOCTOR_ACCESS_TOKEN" | jq
   ```

   Point out the outcome split (acknowledged vs escalated), time-to-outcome,
   the Almaty hourly distribution (including late-night/early-morning exits),
   risk breakdown, and active SafeZone count. The seeded events make this a
   meaningful aggregate data discussion, rather than a screen-only demo.

## Simulating a location update without moving a device

Location updates are intentionally a Socket.IO patient-device action, not an
unauthenticated REST endpoint. Use the patient app/device whenever possible. If
you need a desk-only demo, connect a Socket.IO client to the /location namespace
using Aigul's access token and emit update-location:

```ts
socket.emit("update-location", {
  patientId: "<printed by the seed>",
  latitude: 43.24555,
  longitude: 76.89191,
  accuracy: 12,
});
```

That location is outside the seeded 500 m zone. Keep the same point as the
latest position until the desired Level 1 or Level 2 check has run. Emit the
Home coordinates again when finished to reset the SafeZone state to INSIDE.

## MVP scope to state proactively

- The patient creates the initial SafeZone; caregivers can adjust an existing
  zone after that consented setup.
- There is one active SafeZone per patient, by design for this MVP.
- Primary caregiver is defined by the earliest approved family link; it is not
  a separately editable field yet.
- Doctor access is an approved link and a DOCTOR-role account, not a separate
  clinician-profile table.
- Risk level is clinician-set (LOW, MODERATE, or HIGH); there is no ML pattern
  detector or automatic risk score in this MVP.
- Development pushes are logged/inbox notifications when Firebase is not
  configured. Use a physical device with FCM configured to show OS-level push.
