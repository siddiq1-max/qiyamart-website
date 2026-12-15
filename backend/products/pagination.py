from rest_framework.pagination import PageNumberPagination, _positive_int
from rest_framework.response import Response

class InfiniteScrollPagination(PageNumberPagination):
    page_size = 20
    page_size_query_param = 'limit'
    max_page_size = 300

    def paginate_queryset(self, queryset, request, view=None):
        # Allow ?limit=none or ?page_size=none to skip pagination entirely (used by recommended fetch)
        lim = request.query_params.get(self.page_size_query_param, '').lower()
        ps = request.query_params.get('page_size', '').lower()
        if lim == 'none' or ps == 'none':
            return None
        return super().paginate_queryset(queryset, request, view)

    def get_page_size(self, request):
        if 'page_size' in request.query_params and 'limit' not in request.query_params:
            try:
                return _positive_int(request.query_params['page_size'], strict=True, cutoff=self.max_page_size)
            except (KeyError, ValueError):
                pass
        return super().get_page_size(request)

    def get_paginated_response(self, data):
        return Response({
            'next': self.get_next_link(),
            'results': data
        })
