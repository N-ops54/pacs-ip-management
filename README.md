# PACS AE Title – IP Mapping MVP

A starter application with a dark React dashboard, Express API, PostgreSQL schema, role-based Admin/User access, and Excel import.

## Included
- `schema.sql`: tables, constraints, indexes, and an admin-facing view.
- `backend/scripts/importExcel.js`: imports the supplied PACS mapping workbook into `pacs_modalities`.
- `backend/scripts/createUser.js`: creates an ADMIN or USER account with a bcrypt password hash.
- Express API with JWT authentication and server-side role checks.
- React/Vite frontend with separate Admin and User experiences.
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

Apply the schema separately to each database:

```bash
psql -U postgres -d pacs_ip_dev -f backend/schema.sql
psql -U postgres -d pacs_ip_prod -f backend/schema.sql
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
npm run user:create -- operator USER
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

Open `http://localhost:5173`.

## API
- `POST /api/auth/login` – login
- `GET /api/auth/me` – current user
- `GET /api/user/modalities` – USER-safe columns only
- `PUT /api/user/modalities/:id/ip` – submit/update IP
- `GET /api/admin/dashboard` – ADMIN summary
- `GET /api/admin/modalities` – full records, including PACS and submitted IPs

## MVP behaviour
- USER sees AE Title, Description, Device Name, and an editable IP field only.
- ADMIN sees all imported columns, PACS reference IP, submitted IP, submitter, timestamps, and match status.
- A match is computed server-side from `pacs_ip = submitted_ip`; the Admin row receives a green highlight. Mismatch is red; no submission is amber.
- A user can update their current IP submission. Each change is appended to `user_ip_submission_history`.
- Users cannot access admin endpoints or PACS reference IP through the User API.

## Important implementation notes
1. This MVP compares against the PACS IP snapshot imported from Excel. It does not query live PACS.
2. IP submission does not change PACS or HIS. It only records a proposed/observed machine IP in this portal.
3. The initial role model is `ADMIN` and `USER`. Add hospital SSO and approved role provisioning before production use.
4. Use HTTPS, secure secret management, backups, restricted DB network access, and hospital security review before production.
5. A USER can currently submit an IP for any listed modality. If users should be restricted to assigned departments/modalities, add an assignment table and enforce it in the API.
