import json
from pathlib import Path

source = Path("backend/task-definition-rev17-raw.json")
destination = Path("backend/task-definition-v11.json")

with source.open("r", encoding="utf-8") as file:
    task = json.load(file)

# Remove AWS-generated fields that cannot be supplied when registering.
for field in (
    "taskDefinitionArn",
    "revision",
    "status",
    "requiresAttributes",
    "compatibilities",
    "registeredAt",
    "registeredBy",
    "deregisteredAt",
):
    task.pop(field, None)

# Change only the image, preserving the existing container configuration.
containers = task.get("containerDefinitions", [])
if len(containers) != 1:
    raise SystemExit(
        f"Expected one container; found {len(containers)}. Stopped safely."
    )

containers[0]["image"] = (
    "873593444010.dkr.ecr.ap-south-1.amazonaws.com/"
    "qiyammart-backend:v11"
)

with destination.open("w", encoding="utf-8") as file:
    json.dump(task, file, indent=2)

print(f"Prepared {destination}")
print(f"Container: {containers[0]['name']}")
print(f"Image: {containers[0]['image']}")
print("Existing environment configuration preserved.")