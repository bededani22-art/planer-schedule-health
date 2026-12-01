import {
  compare,
  criticalPath,
  runDcma,
  runExtraChecks,
  type Check,
  type Comparison,
  type CriticalPath,
  type Schedule,
} from "./engine";

export interface Analysis {
  current: Schedule;
  previous: Schedule | null;
  baseline: Schedule | null;
  dcma: Check[];
  extra: Check[];
  cp: CriticalPath;
  comparison: Comparison | null;
}

export function analyse(current: Schedule, previous: Schedule | null, baseline: Schedule | null): Analysis {
  return {
    current,
    previous,
    baseline,
    dcma: runDcma(current, baseline),
    extra: runExtraChecks(current),
    cp: criticalPath(current),
    comparison: previous ? compare(previous, current) : null,
  };
}
