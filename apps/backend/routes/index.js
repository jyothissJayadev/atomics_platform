import { webhook, whatsapp } from "./whatsapp.routes.js";
import healthRouter from "./health.routes.js";
import authRouter from "./auth.js";
import adminRouter from "./admin.js";
import studioRouter from "./studio.routes.js";
import planRouter from "./plan.routes.js";
import supportRouter from "./support.routes.js";
import { clientErrorRouter } from "./errorIngest.routes.js";

export default function mountRoutes(app) {
  app.use("/webhook", webhook);
  app.use("/api/studio/:studioId/whatsapp", whatsapp);
  app.use("/health", healthRouter);
  app.use("/api/auth", authRouter);
  app.use("/admin", adminRouter);
  app.use("/api/studio", studioRouter);
  app.use("/api/plan", planRouter);
  app.use("/api/support", supportRouter);
  app.use("/api/client-errors", clientErrorRouter);
}
