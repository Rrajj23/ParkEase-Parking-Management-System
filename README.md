# ParkEase — Parking Operations Management

ParkEase is a React + Vite frontend with a Java 21 / Spring Boot REST API and MySQL database. It models a staffed mall-style parking facility: an attendant registers a vehicle, the system assigns the first available bay, a unique printed ticket is issued, and an exit attendant retrieves the ticket, records payment and closes the session.

## Implemented workflows

### Worker operations
- Sign in with an individual worker account; the worker identity comes from the authenticated account.
- Start and end a shift; shift duration is stored in `worker_shifts`.
- Register a vehicle with plate and category.
- Automatically allocate the first available parking bay.
- Generate a unique ticket code and print a ticket containing a QR code.
- Retrieve a parking session by ticket code at exit.
- Select cash or card as the recorded payment method, calculate the fee and close the session.
- Entry worker and exit worker are stored separately.

### Admin workspace
- Live facility occupancy, active vehicles and revenue overview.
- Worker performance: entries handled, exits handled, working time and exit-side revenue.
- Historical reports with custom start/end dates, including a last-six-month preset.
- Historical session list and CSV exports.

### Customer experience
- No customer account is required. The customer receives a printed ticket and returns it to the attendant at exit.

## Requirements
- Java 21+
- Maven 3.9+
- Node.js 20+
- MySQL 8+

## Database setup

For a **new database**, run `database/schema.sql` in MySQL Workbench. It creates the tables and seeds three demo workers and 20 parking spaces. Then run `database/auth_migration.sql` to create the login accounts.

For an **existing database** where the ParkEase v2 tables and worker records are already present, back up the database. If `app_users` does not exist, run `database/auth_migration.sql` once. Then run `database/registration_migration.sql` once to add worker self-registration fields and approval status. Do not rerun `migration_v2.sql` if you have already applied it. For a new database, run `schema.sql`, then `auth_migration.sql`, then `registration_migration.sql`.

The configured default MySQL port is `6969`. If your MySQL server uses `3306`, change the port in `DB_URL`.

## Configure and start the backend

Set environment variables before starting Spring Boot. PowerShell example:

```powershell
$env:DB_USERNAME = "root"
$env:DB_PASSWORD = "YOUR_MYSQL_PASSWORD"
$env:DB_URL = "jdbc:mysql://localhost:6969/parking_lot_db23?useSSL=false&serverTimezone=UTC"
```

Open the `backend` folder as a Maven project in IntelliJ and run `ParkingApiApplication.java`, or run:

```powershell
cd backend
mvn spring-boot:run
```

The API runs at `http://localhost:8080`.

## Start the frontend

Open a second terminal:

```powershell
cd frontend
npm.cmd install
npm.cmd run dev
```

Open the Vite URL, normally `http://localhost:5173`.

Optional: copy `.env.example` to `.env` and set `VITE_API_URL` if the backend uses a different URL.

## Login accounts and role access

After the database tables are ready, run `database/auth_migration.sql` **once** against `parking_lot_db23` if `app_users` has not already been created. Then run `database/registration_migration.sql` **once**. The authentication migration creates the `app_users` table and four initial accounts:

| Role | Username | Initial password |
|---|---|---|
| Admin | `admin` | `Admin@12345` |
| Worker (W001) | `worker1` | `Worker@12345` |
| Worker (W002) | `worker2` | `Worker@12345` |
| Worker (W003) | `worker3` | `Worker@12345` |

Change these initial passwords before using the application beyond a local demonstration. Passwords are stored as PBKDF2-HMAC-SHA256 hashes, not plaintext. Login tokens expire after 12 hours and are held in the backend memory; restarting Spring Boot signs everyone out.

Workers can create their own account from the login page using Create an account. New worker registrations are stored as PENDING and cannot log in until an Admin approves them in Admin → Access management. Admins can approve or reject worker requests and create additional Admin accounts from that page. There is no public Admin registration. The first Admin account is seeded by `auth_migration.sql`. After login, Admin accounts are sent to the Admin workspace and can access admin APIs. Worker accounts are sent to the Worker workspace and can only access worker APIs and their own shift. The worker ID is taken from the authenticated account, not supplied by the browser. The Admin/Worker switch and worker profile selector have been removed.

## Demo parking rates

Rates are configured in `ParkingService.java`:
- Car: €3.00 per started hour
- Motorcycle: €1.50 per started hour
- Van: €4.00 per started hour

Each started hour is billed as a full hour, with a minimum one-hour charge. Payment method is recorded as CASH or CARD; this project does not connect to a real payment terminal or bank processor.

## Ticket QR code

The print view includes a QR code generated by the QR Server image endpoint and the ticket code in readable text. The print page needs an internet connection to load that QR image. The ticket code remains visible for manual entry if the QR image cannot load. No camera-based QR scanner is included; a USB scanner that types the decoded ticket code into the ticket field can be used.

## REST API

| Method | Endpoint | Purpose |
|---|---|---|
| POST | `/api/auth/login` | Authenticate approved username/password and issue a bearer token |
| POST | `/api/auth/register` | Public worker registration; creates a pending account |
| GET | `/api/auth/admin/pending-workers` | Admin: list pending worker registrations |
| POST | `/api/auth/admin/workers/{userId}/approve` | Admin: approve a worker account |
| POST | `/api/auth/admin/workers/{userId}/reject` | Admin: reject a worker registration |
| POST | `/api/auth/admin/accounts` | Admin: create another administrator account |
| POST | `/api/auth/logout` | Revoke the current in-memory login token |
| GET | `/api/worker/dashboard` | Worker-safe occupancy and active-session overview |
| GET | `/api/dashboard` | Facility snapshot, live spaces and active sessions |
| GET | `/api/workers` | Active worker profiles |
| GET | `/api/spots` | Parking spaces |
| GET | `/api/vehicles/active` | Active parking sessions |
| GET | `/api/history?from=YYYY-MM-DD&to=YYYY-MM-DD` | Historical sessions; defaults to the last six months |
| POST | `/api/vehicles/entry` | Create a session and ticket; body includes `plateNumber` and `vehicleType`; worker ID is derived from the authenticated account |
| GET | `/api/tickets/{ticketCode}` | Retrieve a ticket |
| POST | `/api/vehicles/ticket/{ticketCode}/exit` | Close ticket; body includes `paymentMethod` (`CASH` or `CARD`); worker ID is derived from the authenticated account |
| POST | `/api/workers/{id}/shift/start` | Start a worker shift |
| POST | `/api/workers/{id}/shift/end` | End a worker shift |
| GET | `/api/workers/{id}/shift` | Current shift state |
| GET | `/api/admin/reports?from=YYYY-MM-DD&to=YYYY-MM-DD` | Period totals, worker performance and daily activity |

## Notes and limitations

- Role-based login and backend API authorization are implemented. Initial demo credentials must be changed before any real deployment.
- Payment is recorded by the attendant; no real card terminal or payment gateway is integrated.
- QR image generation in the print ticket uses an online QR image service; the readable ticket code is the offline fallback.
- For the existing database, back it up before applying the migration. Historical sessions are assigned to demo worker W001 during migration because the original schema did not record worker attribution.
- Configure database credentials using environment variables; credentials are not embedded in `application.properties`.


## Admin worker status

The Admin → Worker management screen now displays each worker's live work status:
- **ON DUTY**: the worker has an open row in `worker_shifts` with `status = 'ACTIVE'`.
- **OFF DUTY**: the worker account is enabled, but no active shift is open.
- **DEACTIVATED**: the worker profile or linked login account is disabled.

This is separate from account approval/login status. The Admin worker list refreshes with the existing 30-second dashboard refresh. No database migration is required; the status is calculated from the existing `workers`, `app_users`, and `worker_shifts` tables.
