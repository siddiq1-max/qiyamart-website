from django.http import JsonResponse


class HealthCheckMiddleware:
    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        health_paths = {"/health/", "/api/v1/accounts/"}

        if request.method == "GET" and request.path in health_paths:
            return JsonResponse({"status": "ok"})

        return self.get_response(request)