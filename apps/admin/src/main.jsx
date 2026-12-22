import React from "react";
import ReactDOM from "react-dom/client";
import { Provider } from "react-redux";
import store from "./store";
import App from "./App";
import AuthProvider from "./auth/AuthProvider";
import { Toaster } from "react-hot-toast";
import { installGlobalErrorReporter } from "./lib/errorReporter";
import "./index.css";

installGlobalErrorReporter();
ReactDOM.createRoot(document.getElementById("root")).render(
  <Provider store={store}>
    <AuthProvider>
      <App />
      <Toaster
        position="bottom-center"
        reverseOrder={false}
        toastOptions={{
          duration: 3000,
          style: {
            borderRadius: "9999px",
            fontSize: "14px",
            boxShadow: "0 10px 30px rgba(0, 0, 0, 0.12)",
            border: "1px solid #f1f5f9",
          },
        }}
      />
    </AuthProvider>
  </Provider>,
);
