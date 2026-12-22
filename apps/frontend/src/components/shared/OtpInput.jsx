import React, { useEffect, useRef } from "react";

// Segmented numeric OTP entry — `length` single-digit boxes with auto-advance,
// backspace-to-previous, and paste/autofill support (a paste or mobile
// autofill landing in any box distributes its digits from that box onward).
// Purely controlled: `value` is a string of up to `length` digits, `onChange`
// receives the next value on every edit, `onComplete` fires once all boxes
// are filled.
export function OtpInput({
  length = 6,
  value = "",
  onChange,
  onComplete,
  autoFocus = true,
  disabled = false,
  className = "",
  digitClassName = "",
}) {
  const inputRefs = useRef([]);

  useEffect(() => {
    if (autoFocus) inputRefs.current[0]?.focus();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const applyDigitsFrom = (index, digits) => {
    const chars = value.split("");
    for (let i = 0; i < digits.length && index + i < length; i++) {
      chars[index + i] = digits[i];
    }
    const joined = chars.slice(0, length).join("");
    onChange(joined);

    const nextIndex = Math.min(index + digits.length, length - 1);
    inputRefs.current[nextIndex]?.focus();

    if (joined.replace(/\D/g, "").length === length) onComplete?.(joined);
  };

  const handleChange = (index, e) => {
    const raw = e.target.value.replace(/\D/g, "");
    if (!raw) {
      const chars = value.split("");
      chars[index] = "";
      onChange(chars.join(""));
      return;
    }
    applyDigitsFrom(index, raw);
  };

  const handleKeyDown = (index, e) => {
    if (e.key === "Backspace" && !value[index] && index > 0) {
      inputRefs.current[index - 1]?.focus();
    }
  };

  const handlePaste = (index, e) => {
    const pasted = e.clipboardData.getData("text").replace(/\D/g, "");
    if (!pasted) return;
    e.preventDefault();
    applyDigitsFrom(index, pasted);
  };

  return (
    <div className={`flex items-center justify-center gap-2 ${className}`}>
      {Array.from({ length }).map((_, i) => (
        <input
          key={i}
          ref={(el) => (inputRefs.current[i] = el)}
          type="text"
          inputMode="numeric"
          autoComplete={i === 0 ? "one-time-code" : "off"}
          maxLength={1}
          value={value[i] || ""}
          disabled={disabled}
          onChange={(e) => handleChange(i, e)}
          onKeyDown={(e) => handleKeyDown(i, e)}
          onPaste={(e) => handlePaste(i, e)}
          className={digitClassName}
        />
      ))}
    </div>
  );
}
