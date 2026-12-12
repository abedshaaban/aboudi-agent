import { useAtomValue } from "@effect/atom-react";
import type { ServerProvider } from "@t3tools/contracts";
import {
  collectLimitAccounts,
  collectLimitPools,
  displayLimitWindows,
  type LimitPool,
  type LimitPoolWindow,
  usageLimitDisplayPercent,
} from "@t3tools/shared/usageLimits";
import { formatDuration } from "@t3tools/shared/usageLimitsCopy";
import { useNavigate } from "@tanstack/react-router";
import * as Schema from "effect/Schema";
import { T, useGT, useMessages } from "gt-react";
import { SlidersHorizontalIcon } from "lucide-react";
import { memo } from "react";

import { useHiddenNavigationEntries } from "../../hooks/useHiddenNavigationEntries";
import { useLocalStorage } from "../../hooks/useLocalStorage";
import { useNowMinute } from "../../hooks/useNowMinute";
import { useClientSettings } from "../../hooks/useSettings";
import { cn } from "../../lib/utils";
import { environmentPresentations } from "../../state/presentation";
import { ProviderInstanceIcon } from "../chat/ProviderInstanceIcon";
import { providerClients } from "../settings/providerDriverMeta";
import { Button } from "../ui/button";
import {
  Menu,
  MenuCheckboxItem,
  MenuGroup,
  MenuGroupLabel,
  MenuPopup,
  MenuTrigger,
} from "../ui/menu";
import { SharedTooltipTrigger } from "../ui/shared-tooltip";
import { barColor } from "../usage/UsageLimits";

type Driver = ServerProvider["driver"];

/** Below this share left, a window reads as nearly spent. */
const LOW_REMAINING_PERCENT = 15;

const HiddenUsageProviders = Schema.Array(Schema.String);
const DEFAULT_HIDDEN_PROVIDERS: typeof HiddenUsageProviders.Type = [];

function driverLabel(driver: Driver): string {
  return providerClients.get(driver)?.label ?? String(driver);
}

function WindowMeter({
  window,
  color,
}: {
  readonly window: LimitPoolWindow;
  readonly color: string;
}) {
  const low = window.remainingPercent <= LOW_REMAINING_PERCENT;
  return (
    <span className="h-1 min-w-0 flex-1 overflow-hidden rounded-full bg-sidebar-border">
      <span
        className={cn("block h-full rounded-full", low && "bg-destructive")}
        style={{
          width: `${window.remainingPercent}%`,
          ...(low ? {} : { backgroundColor: color }),
        }}
      />
    </span>
  );
}

function ProviderRow({
  driver,
  pool,
  now,
  showUsed,
  onOpen,
}: {
  readonly driver: Driver;
  /** Null for a provider that reports no subscription limits. */
  readonly pool: LimitPool | null;
  readonly now: number;
  readonly showUsed: boolean;
  readonly onOpen: () => void;
}) {
  const gt = useGT();
  const m = useMessages();
  const windows = pool === null ? [] : displayLimitWindows(pool);
  const tightest = windows.reduce<LimitPoolWindow | null>(
    (lowest, window) =>
      lowest === null || window.remainingPercent < lowest.remainingPercent ? window : lowest,
    null,
  );
  const label = driverLabel(driver);
  const color = barColor(driver);
  const low = tightest !== null && tightest.remainingPercent <= LOW_REMAINING_PERCENT;
  return (
    <SharedTooltipTrigger
      side="right"
      render={
        <button
          type="button"
          onClick={onOpen}
          aria-label={gt`${{ provider: label }} usage limits`}
          className="flex w-full cursor-pointer items-center gap-2 rounded-md px-2 py-1 text-xs text-sidebar-muted-foreground hover:bg-sidebar-row-hover hover:text-sidebar-foreground"
        />
      }
      label={
        <span className="flex flex-col gap-0.5">
          <span className="font-medium">
            {pool !== null && pool.accounts.length > 1
              ? gt`${{ provider: label }} · ${{ count: pool.accounts.length }} accounts`
              : label}
          </span>
          {tightest === null ? (
            <span>{gt`Reports no subscription limits`}</span>
          ) : (
            windows.map((window) => {
              const reset = window.resets.find((candidate) => candidate.at > now);
              const percent = usageLimitDisplayPercent(window.remainingPercent, showUsed);
              return (
                <span key={`${window.kind}:${window.id}`} className="tabular-nums">
                  {window.label}: {showUsed ? gt`${{ percent }}% used` : gt`${{ percent }}% left`}
                  {reset
                    ? ` · ${gt`resets in ${{ duration: formatDuration(reset.at - now, m) }}`}`
                    : ""}
                </span>
              );
            })
          )}
        </span>
      }
    >
      <ProviderInstanceIcon
        driverKind={driver}
        displayName={label}
        indicatorBackground="var(--sidebar)"
        className="size-4 shrink-0"
        iconClassName="size-3.5"
      />
      <span className="w-20 shrink-0 truncate text-start">{label}</span>
      {tightest === null ? (
        <span className="min-w-0 flex-1 truncate text-end text-sidebar-muted-foreground/60">
          <T>No limit data</T>
        </span>
      ) : (
        <>
          <span className="flex min-w-0 flex-1 items-center gap-1">
            {windows.map((window) => (
              <WindowMeter key={`${window.kind}:${window.id}`} window={window} color={color} />
            ))}
          </span>
          <span className={cn("w-8 shrink-0 text-end tabular-nums", low && "text-destructive")}>
            {usageLimitDisplayPercent(tightest.remainingPercent, showUsed)}%
          </span>
        </>
      )}
    </SharedTooltipTrigger>
  );
}

/**
 * Always-visible usage section listing every provider in use across machines, pooled as on
 * Usage → Limits. Each row shows one meter per limit window and the tightest window's share;
 * the header menu chooses which providers are listed.
 */
export const SidebarUsageStrip = memo(function SidebarUsageStrip() {
  const gt = useGT();
  const presentations = useAtomValue(environmentPresentations.presentationsWithProvidersAtom);
  const showUsed = useClientSettings((settings) => settings.usageLimitsShowUsed);
  const [hiddenEntries] = useHiddenNavigationEntries();
  const [hiddenProviders, setHiddenProviders] = useLocalStorage(
    "t3code.sidebarUsageHiddenProviders",
    DEFAULT_HIDDEN_PROVIDERS,
    HiddenUsageProviders,
  );
  const navigate = useNavigate();
  const now = Date.parse(`${useNowMinute()}:00Z`);
  if (hiddenEntries.includes("usage")) return null;

  const poolByDriver = new Map(
    collectLimitPools(collectLimitAccounts(presentations), now).map(
      (pool) => [pool.driver, pool] as const,
    ),
  );
  const drivers = [
    ...new Set<Driver>([
      ...[...presentations.values()].flatMap((presentation) =>
        (presentation.serverConfig?.providers ?? [])
          .filter((provider) => provider.enabled && provider.installed)
          .map((provider) => provider.driver),
      ),
      ...poolByDriver.keys(),
    ]),
  ].sort((left, right) => driverLabel(left).localeCompare(driverLabel(right)));
  if (drivers.length === 0) return null;

  const shownDrivers = drivers.filter((driver) => !hiddenProviders.includes(driver));
  const openUsage = () => void navigate({ to: "/usage" });
  const toggleProvider = (driver: Driver) =>
    setHiddenProviders((hidden) =>
      hidden.includes(driver)
        ? hidden.filter((candidate) => candidate !== driver)
        : [...hidden, driver],
    );

  return (
    <div data-sidebar-usage-strip className="flex flex-col">
      <div className="flex items-center justify-between ps-2 pe-1">
        <button
          type="button"
          onClick={openUsage}
          className="cursor-pointer text-2xs font-medium tracking-wide text-sidebar-muted-foreground uppercase hover:text-sidebar-foreground"
        >
          <T>Usage</T>
        </button>
        <Menu>
          <MenuTrigger
            render={
              <Button
                size="icon-micro"
                variant="ghost-muted"
                aria-label={gt`Choose providers shown in usage`}
              />
            }
          >
            <SlidersHorizontalIcon className="size-3" />
          </MenuTrigger>
          <MenuPopup align="end" side="top" className="min-w-52">
            <MenuGroup>
              <MenuGroupLabel>{gt`Show usage for`}</MenuGroupLabel>
              {drivers.map((driver) => (
                <MenuCheckboxItem
                  key={driver}
                  checked={!hiddenProviders.includes(driver)}
                  onCheckedChange={() => toggleProvider(driver)}
                >
                  <span className="flex min-w-0 items-center gap-2">
                    <ProviderInstanceIcon
                      driverKind={driver}
                      displayName={driverLabel(driver)}
                      indicatorBackground="var(--popover)"
                      className="size-4 shrink-0"
                      iconClassName="size-3.5"
                    />
                    <span className="min-w-0 flex-1 truncate">{driverLabel(driver)}</span>
                  </span>
                </MenuCheckboxItem>
              ))}
            </MenuGroup>
          </MenuPopup>
        </Menu>
      </div>
      {shownDrivers.map((driver) => (
        <ProviderRow
          key={driver}
          driver={driver}
          pool={poolByDriver.get(driver) ?? null}
          now={now}
          showUsed={showUsed}
          onOpen={openUsage}
        />
      ))}
    </div>
  );
});
