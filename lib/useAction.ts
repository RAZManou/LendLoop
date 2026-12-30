import { useRef, useState } from "react";
import { errorMessage } from "@/lib/errorMessage";

// Runs one mutation at a time and reports its error as a sentence. State
// updates are asynchronous, so two quick clicks could both pass a `pending`
// check. The ref flips at once and closes that gap.
export function useAction() {
  const inFlight = useRef(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run(
    action: () => Promise<unknown>,
    describe: (error: unknown) => string = errorMessage,
  ): Promise<boolean> {
    if (inFlight.current) {
      return false;
    }
    inFlight.current = true;
    setPending(true);
    setError(null);
    try {
      await action();
      return true;
    } catch (caught) {
      setError(describe(caught));
      return false;
    } finally {
      inFlight.current = false;
      setPending(false);
    }
  }

  return { run, pending, error };
}
