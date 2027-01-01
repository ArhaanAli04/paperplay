import { useSyncExternalStore } from "react";
import { current, listen, type Session } from "./session.ts";

const NOBODY: Session = { state: "out" };

export const useSession = () => useSyncExternalStore(listen, current, () => NOBODY);
