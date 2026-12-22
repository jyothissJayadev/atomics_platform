import { useSelector } from "react-redux";

export function usePlan() {
  const plan   = useSelector((s) => s.auth.plan);
  const studio = useSelector((s) => s.auth.studio);
  const usage  = useSelector((s) => s.auth.usage);
  const limits = useSelector((s) => s.auth.limits);

  const tier = plan?.effectiveTier || plan?.tier || "free";
  const isPaid = tier !== "free";
  const isExpired = plan?.status === "expired";

  return {
    plan,
    studio,
    usage,
    limits,
    tier,
    isPaid,
    isExpired,
  };
}
