export const PLAN_LIMITS = {
  free: {
    teamMembers: 0,
  },
  studio: {
    teamMembers: 5,
  },
  agency: {
    teamMembers: 15,
  },
};

// Razorpay amounts in paise (₹ × 100)
export const PLAN_PRICING = {
  studio: {
    amount: 299900, // ₹2,999 in paise
    currency: "INR",
    label: "Studio",
    priceDisplay: "₹2,999/month",
  },
  agency: {
    amount: 499900,
    currency: "INR",
    label: "Agency",
    priceDisplay: "₹4,999/month",
  },
};
