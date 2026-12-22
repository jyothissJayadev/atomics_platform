import { configureStore } from "@reduxjs/toolkit";
import adminAuthReducer from "./slices/adminAuth.slice";

const store = configureStore({
  reducer: {
    adminAuth: adminAuthReducer,
  },
});

export default store;
