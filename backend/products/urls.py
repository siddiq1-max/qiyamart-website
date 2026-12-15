from django.urls import path
from .views import (
    ProductListView,
    ProductDetailView,
    FeaturedProductsView,
    BestsellersProductsView,
    RelatedProductsView,
    CategoryListView,
    CategoryDetailView,
    SubcategoryListView,
    HomeCatalogView,
)
from .bulk_views import (
    BulkProductImportView,
    BulkImportTemplateView,
    BulkImportExportView,
    BulkAssignCategoryView,
)

urlpatterns = [
    path('products/', ProductListView.as_view(), name='product-list'),
    # NOTE: fixed paths must come before products/<slug:slug>/ or the slug route swallows them
    path('products/featured/', FeaturedProductsView.as_view(), name='featured-products'),
    path('products/bestsellers/', BestsellersProductsView.as_view(), name='bestsellers-products'),
    path('products/bulk-import/', BulkProductImportView.as_view(), name='product-bulk-import'),
    path('products/bulk-import/template/', BulkImportTemplateView.as_view(), name='product-bulk-import-template'),
    path('products/bulk-import/export/', BulkImportExportView.as_view(), name='product-bulk-import-export'),
    path('products/bulk-assign/', BulkAssignCategoryView.as_view(), name='product-bulk-assign'),
    path('products/<slug:slug>/related/', RelatedProductsView.as_view(), name='product-related'),
    path('products/<slug:slug>/', ProductDetailView.as_view(), name='product-detail'),
    path('home/', HomeCatalogView.as_view(), name='catalog-home'),
    path('categories/', CategoryListView.as_view(), name='category-list'),
    path('categories/<uuid:pk>/', CategoryDetailView.as_view(), name='category-detail'),
    path('categories/<uuid:pk>/subcategories/', SubcategoryListView.as_view(), name='category-subcategories'),
    path('categories/<slug:slug>/subcategories/', SubcategoryListView.as_view(), name='category-subcategories-by-slug'),
]