# backend/Dockerfile
FROM python:3.12-slim

# Set environment variables
ENV PYTHONDONTWRITEBYTECODE=1
ENV PYTHONUNBUFFERED=1

WORKDIR /app

# Install system dependencies for PostgreSQL and cryptography
RUN apt-get update && apt-get install -y \
    build-essential \
    libpq-dev \
    && rm -rf /var/lib/apt/lists/*

# Install Python dependencies
COPY requirements.txt /app/
RUN python -m pip install --no-cache-dir --index-url https://pypi.org/simple -r requirements.txt

# Copy project files
COPY . /app/

# Collect static files for the Django admin panel
RUN python manage.py collectstatic --noinput

EXPOSE 8000

# We use Uvicorn workers via Gunicorn with custom timeout settings for persistent WebSocket support
CMD ["gunicorn", "config.asgi:application", "-w", "2", "-k", "uvicorn.workers.UvicornWorker", "--bind", "0.0.0.0:8000", "--timeout", "120", "--keep-alive", "5"]