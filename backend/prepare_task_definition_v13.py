import json
from pathlib import Path

source = Path("backend/task-definition-v13-raw.json")
destination = Path("backend/task-definition-v13.json")

with source.open("r", encoding="utf-8") as f:
    task = json.load(f)

for field in (
    "taskDefinitionArn", "revision", "status",
    "requiresAttributes", "compatibilities",
    "registeredAt", "registeredBy", "deregisteredAt",
):
    task.pop(field, None)

containers = task.get("containerDefinitions", [])
if len(containers) != 1:
    raise SystemExit(f"Expected one container, found {len(containers)}")

containers[0]["image"] = (
    "873593444010.dkr.ecr.ap-south-1.amazonaws.com/"
    "qiyammart-backend:v13"
)

with destination.open("w", encoding="utf-8") as f:
    json.dump(task, f, indent=2)

print("Prepared:", destination)
print("Image:", containers[0]["image"])
print(
    "Cloudinary secret configured:",
    any(
        s.get("name") == "CLOUDINARY_API_SECRET"
        for s in containers[0].get("secrets", [])
    ),
)