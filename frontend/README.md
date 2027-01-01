# AMU Dormitory Management System — Frontend

React and Vite frontend for the Arba Minch University dormitory management demo. The shared login routes to four role portals: Administrator, Student, Proctor, and Maintenance.

## Run the frontend by itself

1. Install Node.js (npm is included).
2. Open a terminal in this `frontend` folder.
3. Install dependencies:

   ```bash
   npm install
   ```

4. Start the development server:

   ```bash
   npm run dev
   ```

5. Open the local URL printed by Vite, usually `http://localhost:5173`.

To create a production bundle, run `npm run build`. To check source code with ESLint, run `npm run lint`.

## Run with the backend

For database-backed sign-in and records, follow the complete steps in [`../backend/README.md`](../backend/README.md). In short, start PostgreSQL and the API first, then enable `VITE_API_ENABLED=true` in `.env.local` and start Vite.

## Connected functionality

- All four roles use the shared login page. Students use their Student ID (`NSR/XXXX/YY`); the other roles use their email address.
- The Administrator can register a student account, assign an available compatible bed, deactivate or activate the account, and reset its password.
- Students can submit categorized complaints and track rejection reasons and maintenance completion notes.
- Proctors can verify complaints, assign priority, reject with a reason, and monitor progress in their assigned dormitory.
- Maintenance staff receive only proctor-verified complaints and resolve them with a completion note.
- Dashboard records, notifications, and account changes are stored in PostgreSQL through the backend API.
- Reports can be printed or downloaded as CSV. Settings and password changes are sent to the backend.

Follow [`../backend/README.md`](../backend/README.md) to apply the database migration and start PostgreSQL and the API before Vite.
