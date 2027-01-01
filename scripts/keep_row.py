"""Writes one row into the server's database, or reads it back. container.sh restarts the server in between."""

import asyncio
import os
import sys

from paperplay_agents.database import Database, DatabaseLog
from paperplay_agents.request_log import Entry

ROW = Entry(
    "2027-01-01T00:00:00+00:00", "a-test", "test", "no-model", "ok", 1, id="00000000-0000-4000-8000-000000000001"
)


async def main(what: str) -> int:
    database = Database(os.environ["DATABASE_URL"])
    try:
        if what == "write":
            await DatabaseLog(database).add(ROW)
        rows = await database.fetch("select run from ai_requests where id = %s", ROW.id)
    finally:
        await database.close()
    print(f"{what}: {'the row is there' if rows else 'there is no row'}")
    return int(len(rows) != 1)


if __name__ == "__main__":
    sys.exit(asyncio.run(main(sys.argv[1])))
