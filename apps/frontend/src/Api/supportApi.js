import api from "./api";

export const createTicketApi = (formData) =>
  api.post("/support", formData);

export const getMyTicketsApi = () => api.get("/support/mine");
