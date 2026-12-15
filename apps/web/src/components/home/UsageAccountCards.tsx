import type { ServerProviderUsageWindow } from "@t3tools/contracts";
import {
  type LimitAccount,
  remainingPercent,
  usageLimitDisplayPercent,
} from "@t3tools/shared/usageLimits";
import { formatResetsIn } from "@t3tools/shared/usageLimitsCopy";
import { T, useGT, useMessages } from "gt-react";
import { MonitorIcon } from "lucide-react";

import { cn } from "../../lib/utils";
import { ProviderInstanceIcon } from "../chat/ProviderInstanceIcon";
import { providerClients } from "../settings/providerDriverMeta";

const LOW_REMAINING_PERCENT = 15;
const MAX_RINGS = 3;
const WINDOW_KIND_ORDER: Record<ServerProviderUsageWindow["kind"], number> = {
  session: 0,
  weekly: 1,
  monthly: 2,
  other: 3,
};

function UsageRing({
  window,
  now,
  showUsed,
}: {
  readonly window: ServerProviderUsageWindow;
  readonly now: number;
  readonly showUsed: boolean;
}) {
  const gt = useGT();
  const m = useMessages();
  const remaining = remainingPercent(window);
  const percent = usageLimitDisplayPercent(remaining, showUsed);
  const low = remaining <= LOW_REMAINING_PERCENT;
  const resetsIn = formatResetsIn(window, now, m);
  const label =
    window.kind === "session" && window.windowDurationMins === 300 && window.label === "Session"
      ? gt`5-hour limit`
      : window.label;
  return (
    <div className="@container/ring min-w-0 px-1 @md/home:px-3">
      <div className="flex flex-col items-center gap-2 text-center @[12rem]/ring:flex-row @[12rem]/ring:justify-center @[12rem]/ring:gap-4 @[12rem]/ring:text-start">
        <div className="relative size-16 shrink-0 @[12rem]/ring:size-18">
          <svg
            aria-hidden
            viewBox="0 0 72 72"
            fill="none"
            strokeWidth="5"
            className="size-full -rotate-90"
          >
            <circle cx="36" cy="36" r="32" className="stroke-foreground/10" />
            {percent > 0 ? (
              <circle
                cx="36"
                cy="36"
                r="32"
                pathLength="100"
                strokeLinecap="round"
                strokeDasharray={`${percent} 100`}
                className={cn(
                  window.kind === "weekly" ? "stroke-info-foreground" : "stroke-primary",
                  low && "stroke-error",
                )}
              />
            ) : null}
          </svg>
          <span className="absolute inset-0 flex flex-col items-center justify-center leading-none">
            <span
              className={cn(
                "text-base leading-tight font-semibold tracking-tight tabular-nums",
                low && "text-error-foreground",
              )}
            >
              {percent}%
            </span>
            <span className="text-2xs text-muted-foreground">{showUsed ? gt`used` : gt`left`}</span>
          </span>
        </div>
        <div className="min-w-0 space-y-1 wrap-anywhere">
          <div className="text-sm font-semibold">{label}</div>
          {resetsIn ? (
            <div className="text-xs text-muted-foreground tabular-nums first-letter:uppercase">
              {resetsIn}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}

function AccountRow({
  account,
  now,
  showUsed,
}: {
  readonly account: LimitAccount;
  readonly now: number;
  readonly showUsed: boolean;
}) {
  const providerLabel = providerClients.get(account.driver)?.label ?? String(account.driver);
  const name = account.email ?? account.displayName;
  const windows = account.limits.windows
    .toSorted((left, right) => WINDOW_KIND_ORDER[left.kind] - WINDOW_KIND_ORDER[right.kind])
    .slice(0, MAX_RINGS);
  const detail = [account.plan, account.sourceLabel].filter(Boolean).join(" · ");
  const machines = account.environments.map((environment) => environment.label).join(", ");
  return (
    <li className="grid min-w-0 items-center gap-5 px-4 py-5 @md/home:px-5 @2xl/limits:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] @2xl/limits:py-6">
      <div className="flex min-w-0 items-center gap-3.5">
        <ProviderInstanceIcon
          driverKind={account.driver}
          displayName={providerLabel}
          accentColor={account.accentColor}
          showBadge={Boolean(account.accentColor)}
          badgeContent="none"
          className="size-11 rounded-xl border border-foreground/8 bg-foreground/5"
          iconClassName="size-6"
        />
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 wrap-anywhere">
            <span className="text-base font-semibold tracking-tight">{providerLabel}</span>
            {detail ? <span className="text-xs text-muted-foreground">{detail}</span> : null}
          </div>
          {name && name !== providerLabel ? (
            <div className="text-sm wrap-anywhere">{name}</div>
          ) : null}
          {machines ? (
            <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <MonitorIcon className="size-3.5 shrink-0" aria-hidden />
              <span className="truncate">{machines}</span>
            </div>
          ) : null}
        </div>
      </div>
      {windows.length === 0 ? (
        <span className="text-sm text-muted-foreground @2xl/limits:text-center">
          {account.limits.needsUsageAccess ? <T>Usage access needed</T> : <T>No limit data</T>}
        </span>
      ) : (
        <div className="grid auto-cols-fr grid-flow-col divide-x divide-border/60 @2xl/limits:border-s @2xl/limits:border-border/60">
          {windows.map((window) => (
            <UsageRing
              key={`${window.kind}:${window.id}`}
              window={window}
              now={now}
              showUsed={showUsed}
            />
          ))}
        </div>
      )}
    </li>
  );
}

export function UsageAccountCards({
  accounts,
  now,
  showUsed,
}: {
  readonly accounts: readonly LimitAccount[];
  readonly now: number;
  readonly showUsed: boolean;
}) {
  return (
    <ul className="@container/limits divide-y divide-border/60 last:rounded-b-2xl bg-linear-to-r from-primary/5 via-transparent to-info/5">
      {accounts.map((account) => (
        <AccountRow key={account.key} account={account} now={now} showUsed={showUsed} />
      ))}
    </ul>
  );
}
