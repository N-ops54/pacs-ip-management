# PACS AE Title – IP Mapping MVP

A React/Vite, Express, and PostgreSQL portal for PACS modality IP registration, BME-managed locations, validation, and duplicate warnings.

## Included
- `schema.sql`: tables, constraints, indexes, and an admin-facing view.
- `backend/scripts/importExcel.js`: imports the supplied PACS mapping workbook into `pacs_modalities`.
- `backend/scripts/createUser.js`: creates an ADMIN or BME account with a bcrypt password hash.
- Express API with JWT authentication and server-side role checks.
- React/Vite frontend with separate Admin and BME experiences.
- `.env.dev.example` and `.env.prod.example` to keep environments separate.

## Requirements
- Node.js 20+
- PostgreSQL 14+
- npm

## 1. Create databases
Run in `psql` as a database administrator:

```sql
CREATE DATABASE pacs_ip_dev;
CREATE DATABASE pacs_ip_prod;
```

For a new database, apply the schema:

```bash
psql -U postgres -d pacs_ip_dev -f backend/schema.sql
psql -U postgres -d pacs_ip_prod -f backend/schema.sql
```

For an existing database, preserve its tables and data by applying the migrations in order. Apply these to development first; do not run them against production without a reviewed deployment plan:

```bash
psql -U postgres -d pacs_ip_dev -f backend/migrations/add_submission_location.sql
psql -U postgres -d pacs_ip_dev -f backend/migrations/rename_user_role_to_bme.sql
```

Use the production database only after review, access approval, and deployment hardening.

## 2. Configure backend

```bash
cd backend
npm install
cp .env.dev.example .env
```

Edit `.env` and set `DATABASE_URL`, `JWT_SECRET`, and `PORT`. Example:

```env
DATABASE_URL=postgresql://postgres:your_password@localhost:5432/pacs_ip_dev
JWT_SECRET=replace_with_a_long_random_secret
PORT=4000
CORS_ORIGIN=http://localhost:5173
```

For production, use the production database URL in the deployment environment. Do not commit `.env` files or production secrets.

## 3. Import Excel reference data
Place `PACS_AETitle_IP_Mapping_v2.xlsx` in the project root (the supplied workbook is included in this ZIP), then run:

```bash
cd backend
npm run import:excel -- ../PACS_AETitle_IP_Mapping_v2.xlsx
```

The import is an upsert by AE Title. The workbook's `IP Address` is saved as the PACS reference IP. Existing user submissions are not overwritten.

## 4. Create accounts

```bash
cd backend
npm run user:create -- admin ADMIN
npm run user:create -- biomedical-engineer BME
```

The script prompts for a password. Create separate accounts for each person; do not share accounts.

## 5. Start the application
Terminal 1:

```bash
cd backend
npm run dev
```

Terminal 2:

```bash
cd frontend
npm install
cp .env.example .env
npm run dev
```

Open `http://localhost:5173`. Production builds retain the `/pacs-ip/` deployment prefix from `frontend/vite.config.js`.

## API
- `POST /api/auth/login` – login
- `GET /api/auth/me` – current user
- `GET /api/user/modalities` – BME-safe modality data and duplicate flags
- `POST /api/user/modalities/:id/duplicate-check` – pre-submit duplicate statuses only; never returns PACS IPs
- `PUT /api/user/modalities/:id/ip` – submit/update IP and Location
- `GET /api/admin/dashboard` – ADMIN summary
- `GET /api/admin/modalities` – complete records and duplicate flags
- `GET /api/admin/modalities/:id/history` – submission history including Location

## MVP behaviour
- BME sees AE Title, Description, Device Name, their own submitted IP and Location, and server-generated duplicate statuses. PACS reference IPs and other BME-owned submissions are not returned.
- ADMIN sees all imported columns, PACS reference IP, latest submitted IP and Location, submitter, timestamps, validation status, and all duplicate flags.
- Location is nullable submission metadata in `user_ip_submissions` and its history table. It has no effect on matching or duplicate checks.
- Duplicate statuses are calculated from normalized current database values. The `pacs_modalities.ae_title` unique constraint remains in place; Excel import reports and skips every source row in a duplicate AE_TITLE group before upserting.
- A match is computed server-side from `pacs_ip = submitted_ip`; the Admin row receives a green highlight. Mismatch is red; no submission is amber.
- A user can update their current IP submission. Each change is appended to `user_ip_submission_history`.
- Users cannot access admin endpoints or PACS reference IP through the User API.

## Important implementation notes
1. This MVP compares against the PACS IP snapshot imported from Excel. It does not query live PACS.
2. IP submission does not change PACS or HIS. It only records a proposed/observed machine IP in this portal.
3. The role model is `ADMIN` and `BME`. Existing databases must run the role migration to rename USER while preserving its role ID and user associations.
4. Use HTTPS, secure secret management, backups, restricted DB network access, and hospital security review before production.
5. A BME can create or update only a modality submission owned by that BME account. Add an assignment table if accounts should also be restricted to departments or modality groups.

## Tests

Run backend unit tests and syntax checks:

```bash
cd backend
npm test
node --check src/server.js
```

Run API/database integration tests only against `pacs_ip_dev`. These tests create uniquely named temporary records and remove only those fixtures afterward:

```powershell
$env:RUN_DB_INTEGRATION_TESTS = "1"
npm run test:integration
Remove-Item Env:RUN_DB_INTEGRATION_TESTS
```

Build the production frontend (outputs to `frontend/dist` with `/pacs-ip/` assets):

```bash
cd frontend
npm run build
```
