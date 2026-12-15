import json
from pathlib import Path

source = Path("backend/task-definition-v21-raw.json")
destination = Path("backend/task-definition-v21.json")

with source.open("r", encoding="utf-8") as f:
    task = json.load(f)

# Remove AWS-generated fields before registering a new revision.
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
    raise SystemExit(
        f"Expected one container, found {len(containers)}"
    )

container = containers[0]

# Preserve existing environment variables and update DB settings.
env = {
    item["name"]: item["value"]
    for item in container.get("environment", [])
}

env.update({
    "DB_NAME": "qiyam_mart",
    "DB_USER": "qiyammart_admin",
    "DB_HOST": (
        "qiyammart-db.cb468s6wmt61.ap-south-1."
        "rds.amazonaws.com"
    ),
    "DB_PORT": "5432",
})

container["environment"] = [
    {"name": name, "value": value}
    for name, value in env.items()
]

# Preserve existing secrets, including Cloudinary.
secrets = {
    item["name"]: item["valueFrom"]
    for item in container.get("secrets", [])
}

secrets["DB_PASSWORD"] = (
    "arn:aws:secretsmanager:ap-south-1:873593444010:"
    "secret:qiyammart/database-gBsI3a"
)

container["secrets"] = [
    {"name": name, "valueFrom": value}
    for name, value in secrets.items()
]

# Ensure the new revision uses the currently deployed image.
container["image"] = (
    "873593444010.dkr.ecr.ap-south-1.amazonaws.com/"
    "qiyammart-backend:v13"
)

with destination.open("w", encoding="utf-8") as f:
    json.dump(task, f, indent=2)

print("Prepared:", destination)
print("Image:", container["image"])
print("Database host configured:", bool(env.get("DB_HOST")))
print("Database password uses Secrets Manager:", 
      "DB_PASSWORD" in secrets)
print("Existing secret names preserved:", 
      ", ".join(sorted(secrets.keys())))