// Numeric OTP of `length` digits (e.g. length 4 → "4821"), no leading zero.
// Used for WhatsApp-delivered login/registration codes, and (at the default
// length) the email-based admin login OTP.
export function generateOtp(length = 6) {
  const min = 10 ** (length - 1);
  const max = 10 ** length;
  return Math.floor(min + Math.random() * (max - min)).toString();
}
