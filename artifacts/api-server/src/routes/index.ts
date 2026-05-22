import { Router, type IRouter } from "express";
import healthRouter from "./health";
import athleteRouter from "./athlete";
import sessionsRouter from "./sessions";
import rankingsRouter from "./rankings";
import dashboardRouter from "./dashboard";

const router: IRouter = Router();

router.use(healthRouter);
router.use(athleteRouter);
router.use(sessionsRouter);
router.use(rankingsRouter);
router.use(dashboardRouter);

export default router;
