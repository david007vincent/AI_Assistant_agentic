# Azure Database Setup (PostgreSQL)

Use Azure Database for PostgreSQL Flexible Server with this app.

## 1. Create the database in Azure

1. Azure Portal -> Create resource -> Azure Database for PostgreSQL Flexible Server
2. Pick server name, admin username, and password
3. Create database name: `assistantdb`
4. Networking: allow your IP address

## 2. Build DATABASE_URL

Format:

`postgresql+psycopg://<user>:<password>@<server>.postgres.database.azure.com:5432/<database>?sslmode=require`

Example:

`postgresql+psycopg://assistant_admin:MyStrongPassword@myassistantdb.postgres.database.azure.com:5432/assistantdb?sslmode=require`

## 3. Configure local environment

In `.env`, set:

`DATABASE_URL=postgresql+psycopg://<user>:<password>@<server>.postgres.database.azure.com:5432/<database>?sslmode=require`

To avoid accidental fallback to local SQLite on different PCs, also set:

`ALLOW_SQLITE_FALLBACK=false`

## 4. Install dependencies and run

From project root:

```powershell
& ".venv/Scripts/pip.exe" install -r backend/requirements.txt
Set-Location backend
& "../.venv/Scripts/uvicorn.exe" main:app --host 0.0.0.0 --port 8000 --reload
```

The app auto-creates tables at startup.

## 5. Optional migration from local SQLite

If you already have data in `backend/assistant.db`, export/import is needed (custom script or ETL). Current code does not auto-migrate old SQLite data to PostgreSQL.
