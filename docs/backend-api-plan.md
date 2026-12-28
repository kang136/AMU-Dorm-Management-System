# AMU Dormitory Management System — Backend API plan

This plan connects the existing React role pages to an Express API and PostgreSQL. It describes the initial API boundary; it does not claim that authentication or API routes have been implemented yet.

## First release scope

- Four roles: `administrator`, `student`, `proctor`, and `maintenance`.
- One shared sign-in flow with real server-side authentication.
- PostgreSQL-backed student, building, room, bed, allocation, request, complaint, attendance, inspection, and maintenance data.
- Role-checked API operations. Hiding a button in React is not an access-control check.
- Dashboard summary data returned from the API, so the overview cards use the same records as the detailed pages.

## Data model

| Table | Purpose | Frontend pages |
| --- | --- | --- |
| `users` | Login identity, password hash, role, and account state | Shared login, settings |
| `students` | University student number and academic profile | Administrator students, proctor residents |
| `dormitories` | Dormitory name, code, campus, and state | Administrator dormitories |
| `dormitory_proctors` | Proctors assigned to dormitories | Proctor scope |
| `rooms` | Room number, floor, dormitory, and room state | Administrator and proctor rooms |
| `beds` | Individual assignable beds in each room | Administrator rooms and allocations |
| `allocations` | Student-to-bed assignment and allocation history | Administrator allocations, student room overview |
| `accommodation_requests` | Student requests and staff review decisions | Student requests, administrator requests |
| `complaints` | Student issue reports and follow-up | Student and proctor complaints |
| `attendance_records` | One attendance entry per student per day | Proctor students |
| `room_inspections` | Dated room condition and cleaning checks | Proctor rooms |
| `maintenance_jobs` | Repair work, priority, assignment, and progress | Maintenance requests and jobs |

```mermaid
erDiagram
  USERS ||--o| STUDENTS : account
  USERS ||--o{ DORMITORY_PROCTORS : assigned
  DORMITORIES ||--o{ DORMITORY_PROCTORS : supervised_by
  DORMITORIES ||--o{ ROOMS : contains
  ROOMS ||--o{ BEDS : contains
  STUDENTS ||--o{ ALLOCATIONS : receives
  BEDS ||--o{ ALLOCATIONS : assigned_in
  STUDENTS ||--o{ ACCOMMODATION_REQUESTS : submits
  STUDENTS ||--o{ COMPLAINTS : submits
  ROOMS ||--o{ COMPLAINTS : concerns
  STUDENTS ||--o{ ATTENDANCE_RECORDS : has
  ROOMS ||--o{ ROOM_INSPECTIONS : inspected
  COMPLAINTS ||--o{ MAINTENANCE_JOBS : may_create
  ROOMS ||--o{ MAINTENANCE_JOBS : repaired_at
```

The SQL schema uses foreign keys and checks for row-level consistency. Partial unique indexes prevent two active allocations for the same student or bed. PostgreSQL constraints and indexes are documented in its [constraints guide](https://www.postgresql.org/docs/current/ddl-constraints.html). The application still has to check that a user is allowed to act on the referenced record.

### Frontend-to-database mapping

- Current demo IDs like `STU001` become a `students.student_number`; API responses may also return the internal numeric `studentId`.
- Room labels such as `A-101` are API display codes built from dormitory and room identifiers. The database stores the dormitory foreign key and `room_number` separately.
- Bed labels such as `Bed 02` map to `beds.bed_label`.
- Occupancy and available-bed totals are computed from active beds and active allocations. Avoid storing a second editable room occupancy count that can drift out of sync.
- The two maintenance menu pages are views of `maintenance_jobs`: Requests emphasizes new and unassigned work; Maintenance shows the full workflow.
- Dashboard counts and recent activity are derived from the same tables used by the corresponding list endpoints.

## API conventions

- Base path: `/api/v1`.
- JSON request and response bodies, except sign-in cookies.
- List endpoints accept `q`, `status`, `limit`, and `offset` where relevant. Start with a default page size of 25 and cap the maximum in the server.
- Use consistent errors: `{ "error": { "code": "VALIDATION_ERROR", "message": "...", "fields": {} } }`.
- Return `201` for created records, `200` for reads and updates, `204` for successful delete/cancel with no body, `400` for invalid input, `401` for signed-out requests, `403` for role/scope denial, `404` for missing records, and `409` for conflicts such as a bed that has already been assigned.
- Validate and normalize input on the server. Use parameterized database queries.
- For multi-step room allocation, use a database transaction. The active-allocation indexes provide a final conflict guard if two requests race.

Express supports grouping route handlers with routers, which fits the role and resource boundaries below; see the [Express routing guide](https://expressjs.com/en/guide/routing/).

### Frontend adapter routes implemented in this starter

The first runnable API uses a compact adapter so the existing role dashboards can connect without rewriting every screen at once:

| Method and path | Purpose |
| --- | --- |
| `GET /api/v1/health` | Check API and database connectivity |
| `GET /api/v1/dashboard/data` | Return the signed-in role's dashboard records |
| `GET /api/v1/dashboard/room` | Return the signed-in student's current room allocation |
| `GET /api/v1/dashboard/profile` | Read account profile settings |
| `PATCH /api/v1/dashboard/profile` | Save account profile settings |
| `POST /api/v1/dashboard/records/:section` | Create an allowed record for that role and section |
| `PATCH /api/v1/dashboard/records/:section/:id` | Update an allowed record or record status |
| `DELETE /api/v1/dashboard/records/:section/:id` | Archive, cancel, or withdraw a record according to its state |

The resource-specific routes below remain the clearer long-term API contract. This adapter is the current frontend integration layer and must continue to enforce the same role and ownership checks.

## Routes and permissions

| Method and path | Purpose | Who may use it |
| --- | --- | --- |
| `POST /auth/login` | Verify credentials and start a session | Public |
| `POST /auth/logout` | End the current session | Signed-in users |
| `GET /auth/me` | Return current user and role | Signed-in users |
| `GET /me/profile` | Read account display name, email, phone, and notification preference | Signed-in users |
| `PATCH /me/profile` | Update allowed profile fields and notification preference | Signed-in users |
| `GET /dashboard/summary` | Return role-scoped cards and recent activity | All roles; response filtered by role |
| `GET /students` | Search and page student records | Administrator; proctor gets only assigned dorm residents through the proctor route |
| `POST /students` | Create a student profile | Administrator |
| `GET /students/:studentId` | Read a student profile | Administrator; matching student; assigned proctor for assigned residents |
| `PATCH /students/:studentId` | Update student profile or status | Administrator |
| `GET /dormitories` | List dormitories | Administrator; proctor sees assigned dormitories |
| `POST /dormitories` | Create a dormitory | Administrator |
| `PATCH /dormitories/:dormitoryId` | Update dormitory details/state | Administrator |
| `GET /dormitories/:dormitoryId/rooms` | List rooms and derived capacity/occupancy | Administrator; assigned proctor |
| `POST /dormitories/:dormitoryId/rooms` | Create a room and initial beds | Administrator |
| `PATCH /rooms/:roomId` | Update room state or floor | Administrator |
| `POST /rooms/:roomId/beds` | Add a bed | Administrator |
| `GET /allocations` | Search allocations | Administrator |
| `POST /allocations` | Assign a student to an available bed | Administrator |
| `PATCH /allocations/:allocationId` | Approve, end, or cancel an allocation | Administrator |
| `GET /me/room` | Get the signed-in student's current allocation | Student |
| `GET /me/requests` | List the signed-in student's own requests | Student |
| `POST /me/requests` | Submit an accommodation request | Student |
| `PATCH /me/requests/:requestId/cancel` | Cancel own request while it is pending | Owning student |
| `GET /requests` | List and filter all accommodation requests | Administrator |
| `PATCH /requests/:requestId/review` | Set review status and staff note | Administrator |
| `GET /me/complaints` | List the signed-in student's complaints | Student |
| `POST /me/complaints` | Submit a complaint | Student |
| `PATCH /me/complaints/:complaintId/cancel` | Withdraw own complaint while it is still submitted | Owning student |
| `GET /complaints` | List complaints for admin or assigned dorm | Administrator; assigned proctor |
| `PATCH /complaints/:complaintId/status` | Record review, referral, or resolution | Administrator; assigned proctor within scope |
| `GET /proctor/residents` | List and search assigned dorm residents | Proctor |
| `PUT /proctor/attendance/:studentId/:date` | Create/update a resident's attendance for one date | Proctor assigned to that student's dorm |
| `POST /proctor/rooms/:roomId/inspections` | Add a dated room inspection | Proctor assigned to that room's dorm |
| `GET /maintenance/jobs` | List jobs with status/priority filters | Administrator; maintenance staff |
| `POST /maintenance/jobs` | Create a repair job from a report | Administrator; assigned proctor may report within scope |
| `PATCH /maintenance/jobs/:jobId` | Assign a worker or update job status | Administrator; maintenance staff for allowed workflow changes |
| `GET /reports/summary` | Return role-scoped totals for report pages | All roles; response filtered by role |

Every `me` route derives the user/student identity from the authenticated session; it must not trust a `studentId` supplied by the browser. Proctors must be checked against `dormitory_proctors` before reading or changing a resident, room, complaint, or attendance record.

### Deletion and history

The current frontend demo has delete buttons because its records live only in local browser storage. For the connected system, retain accommodation, complaint, allocation, and maintenance history. Use status changes such as `inactive`, `closed`, `cancelled`, or `ended` for those records. A student may cancel only their own pending request or still-submitted complaint. Room, bed, and dormitory deletion should be allowed only when there are no dependent records; otherwise return `409 CONFLICT`. Update the frontend labels from Delete to Archive, Close, or Cancel as appropriate during API integration.

## Example payloads

Submit an accommodation request:

```json
{
  "requestType": "room_transfer",
  "details": "Request to move to a quieter room."
}
```

Create a maintenance job:

```json
{
  "roomId": 101,
  "complaintId": null,
  "issue": "Broken water tap",
  "priority": "high",
  "locationNote": "Block A, first floor"
}
```

Update maintenance progress:

```json
{
  "jobStatus": "in_progress",
  "assignedToUserId": 12
}
```

## Authentication and role checks

- Store only password hashes in `users.password_hash`; never store or log plaintext passwords.
- The server resolves the current user from the authenticated session on protected routes.
- Use an HttpOnly secure cookie session in production, configure allowed frontend origins explicitly, and add CSRF protection for cookie-authenticated state changes.
- Enforce role and proctor-dorm scope in backend middleware/service functions for every protected operation.
- Keep role values and account status in the database; never accept them from a public registration form.
- Create the first administrator through a one-time local setup command or controlled seed process, not a known default password.

## Build order

1. Apply `backend/database/schema.sql` to a new development database and verify the tables/indexes.
2. Create the Express app, environment config, PostgreSQL connection pool, health route, and a single database query module.
3. Add auth/session and role/scope middleware before opening protected routes.
4. Implement students, dormitories, rooms/beds, and allocations first; use a transaction for allocation.
5. Implement student requests/complaints, proctor attendance/inspections, and maintenance workflows.
6. Add role-scoped summary endpoints.
7. Replace the React local-storage data hook with a small API client and display loading, empty, and error states.
8. Test permissions and core workflows using a development database before connecting real university data.
