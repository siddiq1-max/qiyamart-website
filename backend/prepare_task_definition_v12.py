import json
from pathlib import Path

source = Path("backend/task-definition-v12-raw.json")
destination = Path("backend/task-definition-v12.json")

with source.open("r", encoding="utf-8") as file:
    task = json.load(file)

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

containers = task.get("containerDefinitions", [])
if len(containers) != 1:
    raise SystemExit(f"Expected one container, found {len(containers)}.")

container = containers[0]
container["image"] = (
    "873593444010.dkr.ecr.ap-south-1.amazonaws.com/"
    "qiyammart-backend:v12"
)

# Keep the Cloudinary secret out of plain environment variables.
container["environment"] = [
    item for item in container.get("environment", [])
    if item.get("name") != "CLOUDINARY_API_SECRET"
]

secret_arn = (
    "arn:aws:secretsmanager:ap-south-1:873593444010:"
    "secret:qiyammart/cloudinary-a1FIsU"
)

secrets = container.get("secrets", [])
secrets = [
    item for item in secrets
    if item.get("name") != "CLOUDINARY_API_SECRET"
]
secrets.append({
    "name": "CLOUDINARY_API_SECRET",
    "valueFrom": secret_arn,
})
container["secrets"] = secrets

with destination.open("w", encoding="utf-8") as file:
    json.dump(task, file, indent=2)

print(f"Prepared: {destination}")
print(f"Image: {container['image']}")
print("Cloudinary secret is referenced through Secrets Manager.")
print(f"Environment variable names: {[e['name'] for e in container.get('environment', [])]}")