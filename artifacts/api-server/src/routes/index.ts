import { Router, type IRouter } from "express";
import { requireAuth } from "../middleware/auth";
import healthRouter from "./health";
import profilesRouter from "./profiles";
import athleteRouter from "./athlete";
import sessionsRouter from "./sessions";
import rankingsRouter from "./rankings";
import dashboardRouter from "./dashboard";
import uploadsRouter from "./uploads";
import adminRouter from "./admin";
import followsRouter from "./follows";
import notificationsRouter from "./notifications";
import debugRouter from "./debug";
import verifiedMetricsRouter from "./verified-metrics";

const router: IRouter = Router();

router.use(healthRouter);

// Public routes — no auth required
router.use(profilesRouter);

// All app routes require a valid Supabase JWT
router.use(requireAuth);
router.use(athleteRouter);
router.use(sessionsRouter);
router.use(rankingsRouter);
router.use(dashboardRouter);
router.use(uploadsRouter);
router.use(adminRouter);
router.use(followsRouter);
router.use(notificationsRouter);
router.use(debugRouter);
router.use(verifiedMetricsRouter);

export default router;
