# Qiyamart (`Qiyam Mart`)

Full-stack e-commerce platform with a Django REST + Channels backend, a React + Vite web frontend, Capacitor Android support (`com.qiyammart.app`), and Docker + Nginx deployment configuration.

## Tech Stack

- **Backend:** Django, Django REST Framework, SimpleJWT, Django Channels (`daphne` / `uvicorn`), Celery, PostgreSQL (or SQLite for local dev), Redis, `drf-spectacular`
- **Integrations:** Cashfree Payment Gateway, WhatsApp Meta Cloud API, Firebase Admin (push notifications), Cloudinary (media storage)
- **Frontend:** React 19, Vite, Tailwind CSS v4, Redux Toolkit, TanStack React Query, React Router, Leaflet, Recharts, Framer Motion, Socket.IO client
- **Mobile:** Capacitor Android (`frontend/android/`)
- **Infrastructure & CI/CD:** Docker Compose, Nginx reverse proxy, GitHub Actions workflow for Amazon ECR / ECS (`.github/workflows/deploy.yml`)

## Project Structure

```text
.
├── .github/workflows/deploy.yml   # AWS ECR/ECS backend deployment pipeline
├── backend/                       # Django project & apps
│   ├── accounts/                  # Auth, users, addresses, OTP
│   ├── adminpanel/                # Store settings, banners, delivery slots
│   ├── cart/                      # Shopping cart
│   ├── config/                    # Django settings, URLs, ASGI/WSGI
│   ├── delivery/                  # Delivery agents & live tracking WebSockets
│   ├── discounts/                 # Coupons & discounts
│   ├── notifications/             # Push & real-time notifications
│   ├── orders/                    # Order management
│   ├── payments/                  # Cashfree / PayU payment handling
│   ├── products/                  # Catalog & categories
│   ├── reviews/                   # Product reviews
│   ├── support/                   # Support tickets & chat
│   ├── wallet/                    # User wallet
│   ├── .env.example
│   ├── Dockerfile
│   └── requirements.txt
├── frontend/                      # React + Vite + Capacitor app
│   ├── android/                   # Capacitor Android project
│   ├── src/                       # Pages, components, Redux, services
│   ├── .env.example
│   ├── capacitor.config.json
│   ├── Dockerfile
│   └── package.json
├── nginx/default.conf             # Reverse proxy for frontend, /api/, /admin/, /ws/
└── docker-compose.yml             # Postgres, Redis, backend, Celery worker, Nginx
```

## Local Development Setup

### 1. Backend (Django)

```bash
cd backend
python -m venv venv
# Windows: venv\Scripts\activate
# macOS/Linux: source venv/bin/activate
pip install -r requirements.txt
```

Create your environment file from the example:

```bash
cp .env.example .env
```

For quick local development, `.env.example` defaults to `USE_SQLITE=True` and `USE_INMEMORY_CHANNEL_LAYER=True` (no PostgreSQL or Redis server required). Run migrations and start the server:

```bash
python manage.py migrate
python manage.py runserver
```

### 2. Frontend (React + Vite)

```bash
cd frontend
npm install
```

Copy `frontend/.env.example` to `frontend/.env` and update `VITE_API_URL`, `VITE_WS_URL`, and `VITE_FIREBASE_VAPID_KEY` as needed for your local or production backend, then run:

```bash
npm run dev
```

To build for production:

```bash
npm run build
```

### 3. Docker Compose

To run PostgreSQL, Redis, Django backend, Celery worker, and Nginx together:

```bash
docker compose up --build
```

Nginx serves the app on port `80` and proxies `/api/`, `/admin/`, and `/ws/` to the backend service.
