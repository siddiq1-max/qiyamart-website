from django.urls import path
from .views import (
    CustomerTicketListCreateView,
    CustomerTicketDetailView,
    SendTicketMessageView,
    AdminTicketListView,
    AdminTicketDetailUpdateView,
)

urlpatterns = [
    # Customer endpoints
    path('tickets/', CustomerTicketListCreateView.as_view(), name='customer-tickets'),
    path('tickets/<uuid:pk>/', CustomerTicketDetailView.as_view(), name='customer-ticket-detail'),
    path('tickets/<uuid:pk>/messages/', SendTicketMessageView.as_view(), name='ticket-message-send'),

    # Admin endpoints
    path('admin/tickets/', AdminTicketListView.as_view(), name='admin-ticket-list'),
    path('admin/tickets/<uuid:pk>/', AdminTicketDetailUpdateView.as_view(), name='admin-ticket-detail'),
]