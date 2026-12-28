# AMU Dormitory API

Express API for the React frontend. It uses PostgreSQL for role accounts, dormitory records, allocations, student requests, complaints, attendance, inspections, and maintenance jobs.

## Start the full local stack on Windows

### 1. Install PostgreSQL on Windows

Download the [official Windows PostgreSQL installer](https://www.postgresql.org/download/windows/). In the installer, keep PostgreSQL Server, pgAdmin, and Command Line Tools selected. Set a password for the `postgres` account and keep port `5432` unless it is already in use.

In pgAdmin, connect to the local server and open the Query Tool on the `postgres` database. Replace the example password with one you choose. Run each statement separately using the Execute button.

```sql
CREATE ROLE amu_app WITH LOGIN PASSWORD 'choose-a-local-password';
CREATE DATABASE amu_dormitory OWNER amu_app;
```

### 2. Configure and start the API

For a new local setup, open a VS Code terminal in `backend` and copy the example settings:

```bash
Copy-Item .env.example .env
```

Edit `backend/.env` and set `DATABASE_URL` to match the password and database you created, for example `postgres://amu_app:choose-a-local-password@localhost:5432/amu_dormitory`. Then run

```powershell
npm install
npm run db:schema
npm run db:seed
npm run dev
```

On Command Prompt, use `copy .env.example .env` in place of `Copy-Item`. Keep the API terminal running. It listens at `http://localhost:4000`; `http://localhost:4000/api/v1/health` checks the database connection. Keep your existing `.env` when updating an installation.

The seed script creates the initial blocks and local demonstration staff accounts. It does not create students. Register students from the administrator dashboard. Staff use the password printed by `npm run db:seed` (default: `DormDemo123!`):

| Role | Login name |
| --- | --- |
| Administrator | `administrator@amu.edu.et` |
| Male Proctor, Block A | `maleproctor` |
| Female Proctor, Block B | `femaleproctor` |
| Maintenance | `maintenance@amu.edu.et` |

These are demonstration accounts. Change the local password with `DEMO_PASSWORD` in `.env` before running the seed script if you prefer.

### 3. Start the React frontend

Open a third terminal in the project root:

```bash
cd frontend
Copy-Item .env.example .env.local
npm install
npm run dev
```

On Command Prompt, use `copy .env.example .env.local`. Open the Vite URL shown in the terminal, usually `http://localhost:5173`. Sign-in and dashboard records use the API and PostgreSQL.

Docker is optional. If you already use Docker Desktop, the project root also has a `compose.yaml` PostgreSQL setup; it does not need WSL when PostgreSQL is installed directly on Windows.

## Complaint and student account workflows

- Students sign in with their Student ID (`NSR/XXXX/YY`) and the password set by the administrator.
- Administrators register student details, set the initial password, and choose an available bed that matches the dormitory gender policy. Passwords are stored as bcrypt hashes.
- Students can submit complaints with a category and optional JPG, PNG, or WebP photo. Proctors verify with Low, Medium, High, or Urgent priority, or reject with a reason. Verified complaints enter the maintenance queue; maintenance must save a completion note to resolve them.
- Complaint updates and notifications are stored in PostgreSQL and are visible to the student and assigned proctor.
- Run `npm run db:schema` after updating the app. It creates a new schema when needed and applies the additive complaint/account migration to an existing database.

## Useful commands

- `npm run db:schema` creates the initial schema or safely applies the current migration to an existing database.
- `npm run db:seed` creates or updates demonstration users and records. Do not run it against production data.
- `npm run dev` starts the API with Node's watch mode.
- `npm start` starts the API without watch mode.
- `npm run lint` checks backend JavaScript.
- If you use the optional Compose database, `docker compose down` stops it. Add `-v` only if you intentionally want to delete its local database volume.

## Notes

- The API stores sessions in PostgreSQL and sends an HttpOnly cookie to the browser.
- The base schema is in [database/schema.sql](database/schema.sql). Existing databases receive the migrations in [database/migrations](database/migrations) when running `npm run db:schema`.
- For production, replace local passwords and the session secret, use HTTPS, and review the security and deployment configuration.
