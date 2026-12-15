
package com.qiyammart.app;

import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.JSObject;

import com.cashfree.pg.api.CFPaymentGatewayService;
import com.cashfree.pg.core.api.CFSession;
import com.cashfree.pg.core.api.callback.CFCheckoutResponseCallback;
import com.cashfree.pg.core.api.exception.CFException;
import com.cashfree.pg.core.api.utils.CFErrorResponse;
import com.cashfree.pg.core.api.webcheckout.CFWebCheckoutPayment;
import com.cashfree.pg.core.api.webcheckout.CFWebCheckoutTheme;

@CapacitorPlugin(name = "CashfreeNative")
public class CashfreeNativePlugin extends Plugin
        implements CFCheckoutResponseCallback {

    private PluginCall pendingCall;

    @Override
    public void load() {
        super.load();

        try {
            CFPaymentGatewayService.getInstance()
                    .setCheckoutCallback(this);
        } catch (CFException e) {
            android.util.Log.e(
                    "CashfreeNative",
                    "Callback registration failed",
                    e
            );
        }
    }

    @PluginMethod
    public void startPayment(PluginCall call) {

        String paymentSessionId =
                call.getString("paymentSessionId");

        String orderId =
                call.getString("orderId");

        String environment =
                call.getString("environment", "sandbox");

        if (paymentSessionId == null || paymentSessionId.trim().isEmpty()) {
            call.reject("Payment session ID is required.");
            return;
        }

        if (orderId == null || orderId.trim().isEmpty()) {
            call.reject("Cashfree order ID is required.");
            return;
        }

        if (pendingCall != null) {
            call.reject("Another payment is already in progress.");
            return;
        }

        pendingCall = call;

        getActivity().runOnUiThread(() -> {
            try {
                CFSession.Environment cfEnvironment =
                        "production".equalsIgnoreCase(environment)
                                ? CFSession.Environment.PRODUCTION
                                : CFSession.Environment.SANDBOX;

                CFSession session =
                        new CFSession.CFSessionBuilder()
                                .setEnvironment(cfEnvironment)
                                .setPaymentSessionID(paymentSessionId)
                                .setOrderId(orderId)
                                .build();

                CFWebCheckoutTheme theme =
                        new CFWebCheckoutTheme.CFWebCheckoutThemeBuilder()
                                .setNavigationBarBackgroundColor("#000333")
                                .setNavigationBarTextColor("#FFFFFF")
                                .build();

                CFWebCheckoutPayment payment =
                        new CFWebCheckoutPayment.CFWebCheckoutPaymentBuilder()
                                .setSession(session)
                                .setCFWebCheckoutUITheme(theme)
                                .build();

                CFPaymentGatewayService.getInstance()
                        .doPayment(getActivity(), payment);

            } catch (Exception e) {
                android.util.Log.e(
                        "CashfreeNative",
                        "Unable to start checkout",
                        e
                );

                rejectPendingCall(
                        "Unable to start Cashfree checkout: " + e.getMessage()
                );
            }
        });
    }

    @Override
    public void onPaymentVerify(String orderID) {

        PluginCall call = pendingCall;
        pendingCall = null;

        if (call == null) return;

        JSObject result = new JSObject();
        result.put("status", "VERIFY");
        result.put("orderId", orderID);

        call.resolve(result);
    }

    @Override
    public void onPaymentFailure(
            CFErrorResponse errorResponse,
            String orderID
    ) {
        PluginCall call = pendingCall;
        pendingCall = null;

        if (call == null) return;

        JSObject result = new JSObject();
        result.put("status", "FAILED");
        result.put("orderId", orderID);
        result.put(
                "message",
                errorResponse != null
                        ? errorResponse.getMessage()
                        : "Payment failed or was cancelled."
        );

        call.resolve(result);
    }

    private void rejectPendingCall(String message) {
        PluginCall call = pendingCall;
        pendingCall = null;

        if (call != null) {
            call.reject(message);
        }
    }
}
