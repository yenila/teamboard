import { useRef, useState } from "react";

// Lock immediately, including two submits before React renders the disabled button.
export function useSubmission() {
  const active = useRef(false);
  const [pending, setPending] = useState(false);

  function begin() {
    if (active.current) return false;
    active.current = true;
    setPending(true);
    return true;
  }

  function finish() {
    active.current = false;
    setPending(false);
  }

  return { pending, begin, finish };
}
