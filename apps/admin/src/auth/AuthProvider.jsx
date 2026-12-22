import { useEffect } from "react";
import { useDispatch, useSelector } from "react-redux";
import { checkAdminAuth, logout } from "../store/slices/adminAuth.slice";

export default function AuthProvider({ children }) {
  const dispatch = useDispatch();
  const { accessToken } = useSelector((state) => state.adminAuth);

  useEffect(() => {
    if (accessToken) {
      dispatch(checkAdminAuth())
        .unwrap()
        .catch(() => {
          dispatch(logout());
        });
    }
  }, [accessToken, dispatch]);

  return children;
}
