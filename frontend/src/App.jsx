import { BrowserRouter, Routes, Route, Outlet, Navigate } from "react-router-dom";

// Layouts
import { AdminLayout } from './layouts/AdminLayout';
import DeliveryLayout from "./layouts/DeliveryLayout";
import { ProtectedRoute } from "./components/auth/ProtectedRoute";

// Pages
import HomePage from "./pages/HomePage";
import ShopPage from "./pages/ShopPage";
import BuyAgainPage from "./pages/BuyAgainPage";
import CartPage from "./pages/CartPage";
import CheckoutPage from "./pages/CheckoutPage";
import OrdersPage from "./pages/OrdersPage";
import AddressManagerPage from "./pages/AddressManagerPage";
import ProductDetailPage from "./pages/ProductDetailPage";
import OrderTrackingPage from "./pages/OrderTrackingPage";
import WalletDashboardPage from "./pages/WalletDashboardPage";
import WishlistPage from "./pages/WishlistPage";
import AuthPage from "./pages/AuthPage";
import NotificationsPage from './pages/NotificationsPage';
import { BottomNav } from "./components/navigation/BottomNav";
import PushNotificationManager from './components/notifications/PushNotificationManager';
import InstallPromptManager from "./components/common/InstallPromptManager";
import { PopupProvider } from "./context/PopupContext";
import ProfilePage from './pages/ProfilePage';
import SupportPage from "./pages/SupportPage";
import ContactUsPage from "./pages/ContactUsPage";
import TermsAndConditionsPage from "./pages/TermsAndConditionsPage";
import RefundsAndCancellationsPage from "./pages/RefundsAndCancellationsPage";
import PrivacyPolicyPage from "./pages/PrivacyPolicyPage";
import MyTicketsPage from './pages/MyTicketsPage';
import RaiseTicketPage from './pages/RaiseTicketPage';
import TicketChatPage from './pages/TicketChatPage';
import NotFoundPage from "./pages/NotFoundPage";
import PaymentResultPage from "./pages/PaymentResultPage";

// Admin Pages
import { AdminDashboardPage } from './pages/admin/DashboardPage';
import AdminAnalyticsPage from "./pages/admin/AnalyticsPage";
import OfflineBillingPage from "./pages/admin/OfflineBillingPage";
import ProductManagementPage from "./pages/admin/ProductManagementPage";
import CategoryManagementPage from "./pages/admin/CategoryManagementPage";
import OrderManagementPage from "./pages/admin/OrderManagementPage";
import CustomerManagementPage from "./pages/admin/CustomerManagementPage";
import CouponManagementPage from "./pages/admin/CouponManagementPage";
import ReviewModerationPage from "./pages/admin/ReviewModerationPage";
import PushAlertsPage from "./pages/admin/PushAlertsPage";
import StoreSettingsPage from "./pages/admin/StoreSettingsPage";
import AdminTicketList from "./pages/admin/AdminTicketList";
import AdminTicketDetails from "./pages/admin/AdminTicketDetails";

// Delivery Pages
import DeliveryDashboard from "./pages/delivery/DeliveryDashboardPage";
import AssignedOrdersPage from "./pages/delivery/AssignedOrdersPage";
import OrderDetailsPage from "./pages/delivery/OrderDetailsPage";
import DeliveryHistoryPage from "./pages/delivery/DeliveryHistoryPage";
import DeliveryProfilePage from "./pages/delivery/DeliveryProfilePage";
import DeliveryRegisterPage from "./pages/delivery/DeliveryRegisterPage";


function App() {
  return (
    <BrowserRouter>
      <PopupProvider>
        <PushNotificationManager />
        <InstallPromptManager />
        <Routes>
        {/* Auth / Standalone Pages (No Navbar) */}
        <Route path="/login" element={<AuthPage />} />

        {/* Storefront / Customer Routes */}
        <Route element={<StorefrontLayout />}>
          <Route path="/" element={<HomePage />} />
          <Route path="/shop" element={<ShopPage />} />
          <Route path="/categories" element={<ShopPage />} />
          <Route path="/buy-again" element={<BuyAgainPage />} />
          <Route path="/cart" element={<CartPage />} />
          <Route path="/checkout" element={<CheckoutPage />} />
          <Route path="/payment-result" element={<PaymentResultPage />} />
          <Route path="/addresses" element={<AddressManagerPage />} />
          <Route path="/product/:slug" element={<ProductDetailPage />} />
          <Route path="/orders/track" element={<OrderTrackingPage />} />
          <Route path="/orders" element={<OrdersPage />} />
          <Route path="/notifications" element={<NotificationsPage />} />
          <Route path="/wishlist" element={<WishlistPage />} />
          <Route path="/wallet" element={<WalletDashboardPage />} />

          <Route 
            path="/profile" 
            element={
              localStorage.getItem('access_token') || localStorage.getItem('token') ? (
                <ProfilePage />
              ) : (
                <Navigate to="/login" replace />
              )
            } 
          />
          
          <Route path="/support" element={<SupportPage />} />
          <Route path="/contact-us" element={<ContactUsPage />} />
          <Route path="/contact" element={<ContactUsPage />} />
          <Route path="/terms-and-conditions" element={<TermsAndConditionsPage />} />
          <Route path="/terms" element={<TermsAndConditionsPage />} />
          <Route path="/refunds-and-cancellations" element={<RefundsAndCancellationsPage />} />
          <Route path="/refund-policy" element={<RefundsAndCancellationsPage />} />
          <Route path="/cancellation-policy" element={<RefundsAndCancellationsPage />} />
          <Route path="/privacypolicy" element={<PrivacyPolicyPage />} />
          <Route path="/privacy-policy" element={<PrivacyPolicyPage />} />

          <Route path="/tickets" element={<MyTicketsPage />} />
          <Route path="/tickets/new" element={<RaiseTicketPage />} />
          <Route path="/tickets/:id" element={<TicketChatPage />} />
        </Route>

        {/* Public Delivery Partner Registration */}
        <Route path="/delivery/register" element={<DeliveryRegisterPage />} />

        {/* Protected Delivery Partner Routes */}
        <Route element={<ProtectedRoute allowedRoles={['DELIVERY', 'ADMIN']} />}>
          <Route path="/delivery" element={<DeliveryLayout />}>
            <Route index element={<Navigate to="/delivery/dashboard" replace />} />
            <Route path="dashboard" element={<DeliveryDashboard />} />
            <Route path="orders" element={<AssignedOrdersPage />} />
            <Route path="orders/:orderId" element={<OrderDetailsPage />} />
            <Route path="history" element={<DeliveryHistoryPage />} />
            <Route path="profile" element={<DeliveryProfilePage />} />
            <Route path="notifications" element={<NotificationsPage />} />
          </Route>
        </Route>

        {/* Protected Admin Routes */}
        <Route element={<ProtectedRoute allowedRoles={['ADMIN']} />}>
          <Route path="/admin" element={<AdminLayout />}>
            <Route index element={<AdminDashboardPage />} />
            <Route path="dashboard" element={<AdminDashboardPage />} />
            <Route path="analytics" element={<AdminAnalyticsPage />} />
            <Route path="pos" element={<OfflineBillingPage />} />
            <Route path="offline-billing" element={<OfflineBillingPage />} />
            <Route path="products" element={<ProductManagementPage />} />
            <Route path="categories" element={<CategoryManagementPage />} />
            <Route path="orders" element={<OrderManagementPage />} />
            <Route path="customers" element={<CustomerManagementPage />} />
            <Route path="coupons" element={<CouponManagementPage />} />
            <Route path="reviews" element={<ReviewModerationPage />} />
            <Route path="push-alerts" element={<PushAlertsPage />} />
            <Route path="settings" element={<StoreSettingsPage />} />
            <Route path="notifications" element={<NotificationsPage />} />
            <Route path="support" element={<AdminTicketList />} />
            <Route path="support/:id" element={<AdminTicketDetails />} />
          </Route>
        </Route>

        {/* Fallback */}
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
      </PopupProvider>
    </BrowserRouter>
  );
}

export default App;

function StorefrontLayout() {
  return (
    <div className="app-surface">
      <BottomNav />
      <Outlet />
    </div>
  );
}