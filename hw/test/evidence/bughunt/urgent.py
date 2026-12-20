"""Extract only urgent submissions from failed Playwright tests, without headers or session data."""
import csv
import json
from pathlib import Path
import re
import sys
from zipfile import ZipFile

root = Path(__file__).resolve().parent
table = csv.writer(sys.stdout, delimiter="\t", lineterminator="\n")
table.writerow(["TC", "method", "endpoint", "urgent", "lines", "HTTP", "error", "trace", "network", "line"])
for path in sorted((root / "test-results").glob("*/trace.zip")):
    tc = re.search(r"TC-[A-Z0-9]+-\d+", path.parent.name)[0]
    with ZipFile(path) as archive:
        for name in archive.namelist():
            if not name.endswith(".network"):
                continue
            for number, entry in enumerate(archive.read(name).splitlines(), 1):
                snapshot = json.loads(entry)["snapshot"]
                request = snapshot["request"]
                if request["method"] != "POST" or not request["url"].endswith("/api/submit"):
                    continue
                data = json.loads(archive.read(request["postData"]["_file"]))
                if data.get("urgent") is not True:
                    continue
                response = snapshot["response"]
                body = json.loads(archive.read(response["content"]["_file"]))
                table.writerow([tc, "POST", "/api/submit", "true", len(data["lines"].splitlines()),
                                response["status"], body.get("error", ""), path.relative_to(root), name, number])
