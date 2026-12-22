import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { GoogleOAuthProvider } from "@react-oauth/google";
import { Provider } from "react-redux";
import App from "./App";
import { store } from "./store/store";
import { installGlobalErrorReporter } from "./lib/errorReporter";
import "./index.css";

installGlobalErrorReporter();

if (window.location.pathname === "/impersonate") {
  const params = new URLSearchParams(window.location.hash.slice(1));
  const token = params.get("token");
  if (token) {
    localStorage.setItem("accessToken", token);
    localStorage.removeItem("refreshToken");
    localStorage.setItem("impersonating", JSON.stringify({ adminOrigin: params.get("from") || "" }));
  }
  window.location.replace("/settings/profile");
} else {
  ReactDOM.createRoot(document.getElementById("root")).render(
    <Provider store={store}>
      <GoogleOAuthProvider clientId={import.meta.env.VITE_GOOGLE_CLIENT_ID}>
        <BrowserRouter><App /></BrowserRouter>
      </GoogleOAuthProvider>
    </Provider>,
  );
}
