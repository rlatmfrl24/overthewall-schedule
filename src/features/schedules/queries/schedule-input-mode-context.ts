import { createContext, useContext } from "react";
import type { ScheduleInputMode } from "@contracts/schedule-input-mode";

export interface ScheduleInputModePreference {
  mode: ScheduleInputMode;
  reading: boolean;
  readFailed: boolean;
  saving: boolean;
  failedMode?: ScheduleInputMode;
  selectMode: (mode: ScheduleInputMode) => void;
  reload: () => void;
  resolveAccountMode?: () => Promise<ScheduleInputMode>;
}

const ScheduleInputModeContext = createContext<ScheduleInputModePreference | null>(null);

export const ScheduleInputModeContextProvider = ScheduleInputModeContext.Provider;
export const useScheduleInputModePreference = () => useContext(ScheduleInputModeContext);
