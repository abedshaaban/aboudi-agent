import { useAtomValue } from "@effect/atom-react";
import { scopeThreadRef } from "@t3tools/client-runtime/environment";
import { threadRuntimeIsActive } from "@t3tools/client-runtime/state/shell";
import {
  collectLimitAccounts,
  collectLimitPools,
  displayLimitWindows,
  type LimitPool,
  usageLimitDisplayPercent,
} from "@t3tools/shared/usageLimits";
import { useNavigate } from "@tanstack/react-router";
import { T, useGT } from "gt-react";
import {
  ActivityIcon,
  ChartNoAxesColumnIcon,
  ChevronRightIcon,
  CircleCheckIcon,
  ClockIcon,
  CoffeeIcon,
  GaugeIcon,
  MessageSquareDashedIcon,
} from "lucide-react";
import type { ReactNode } from "react";

import { isElectron } from "../../env";
import { useNowMinute } from "../../hooks/useNowMinute";
import { useClientSettings } from "../../hooks/useSettings";
import { cn } from "../../lib/utils";
import { useOpenPrLink } from "../../lib/openPullRequestLink";
import { buildThreadRouteParams } from "../../threadRoutes";
import { formatRelativeTimeLabel } from "../../timestampFormat";
import { useProjects, useVisibleThreadShells } from "../../state/entities";
import { environmentPresentations } from "../../state/presentation";
import { ProviderInstanceIcon } from "../chat/ProviderInstanceIcon";
import { PullRequestGlyph } from "../pullRequest/pullRequestIcons";
import { NoProjectsHero } from "../NoProjectsHero";
import { providerClients } from "../settings/providerDriverMeta";
import { Button } from "../ui/button";
import { EmptyDescription } from "../ui/empty";
import { SidebarInset } from "../ui/sidebar";
import { barColor } from "../usage/UsageLimits";
import { WorkspacePageHeader } from "../WorkspacePageHeader";
import { workspaceAreaProps } from "../../lib/workspaceFocus";

const RECENT_LIMIT = 6;
const PR_LIMIT = 12;
const LOW_REMAINING_PERCENT = 15;

// A soft accent glow at the top so the home surface reads as its own place, in either theme.
const HOME_BACKGROUND =
  "radial-gradient(1100px 420px at 18% -8%, color-mix(in oklab, var(--primary) 9%, transparent), transparent 60%), radial-gradient(900px 380px at 100% 0%, color-mix(in oklab, var(--primary) 6%, transparent), transparent 55%)";

const rowClassName =
  "flex w-full cursor-pointer items-center gap-3 rounded-lg px-2.5 py-2 text-start text-sm text-foreground outline-none transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset";

function useThreads() {
  return useVisibleThreadShells();
}

function runningThreadsOf(threads: ReturnType<typeof useThreads>) {
  return threads.filter(
    (thread) =>
      thread.archivedAt === null &&
      (threadRuntimeIsActive(thread.runtime) || thread.remoteWorking === true),
  );
}

function openPrsOf(threads: ReturnType<typeof useThreads>) {
  const seen = new Set<string>();
  const prs: Array<{
    readonly key: string;
    readonly url: string;
    readonly repository: string;
    readonly number: number;
    readonly title: string;
    readonly isDraft: boolean;
  }> = [];
  for (const thread of threads) {
    if (thread.archivedAt !== null) continue;
    for (const pr of thread.pullRequests) {
      if (pr.snapshot?.state !== "open") continue;
      const key = `${pr.host}/${pr.repository}#${pr.number}`;
      if (seen.has(key)) continue;
      seen.add(key);
      prs.push({
        key,
        url: pr.url,
        repository: pr.repository,
        number: pr.number,
        title: pr.snapshot.title ?? thread.title,
        isDraft: pr.snapshot.isDraft === true,
      });
    }
  }
  return prs;
}

function poolTightestRemaining(pool: LimitPool): number {
  return displayLimitWindows(pool).reduce(
    (lowest, window) => Math.min(lowest, window.remainingPercent),
    100,
  );
}

function Card({
  icon,
  title,
  count,
  action,
  children,
}: {
  readonly icon: ReactNode;
  readonly title: ReactNode;
  readonly count?: number;
  readonly action?: ReactNode;
  readonly children: ReactNode;
}) {
  return (
    <section className="flex min-h-0 min-w-0 flex-col rounded-xl border border-border/70 bg-card/60 shadow-xs/5 backdrop-blur-sm">
      <div className="flex min-h-11 shrink-0 items-center gap-2.5 border-b border-border/50 px-4">
        <span aria-hidden className="shrink-0 text-muted-foreground [&_svg]:size-4">
          {icon}
        </span>
        <h2 className="text-sm font-semibold text-foreground">{title}</h2>
        {count !== undefined && count > 0 ? (
          <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-muted px-1.5 text-xs font-medium text-muted-foreground tabular-nums">
            {count}
          </span>
        ) : null}
        <span className="flex-1" />
        {action}
      </div>
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden p-1.5">{children}</div>
    </section>
  );
}

function EmptyLine({ icon, children }: { readonly icon: ReactNode; readonly children: ReactNode }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-2.5 px-4 py-6 text-center text-balance">
      <span
        aria-hidden
        className="flex size-9 items-center justify-center rounded-full bg-foreground/5 text-muted-foreground [&_svg]:size-4.5"
      >
        {icon}
      </span>
      <EmptyDescription>{children}</EmptyDescription>
    </div>
  );
}

function StatTile({
  icon,
  value,
  label,
  tone = "default",
}: {
  readonly icon: ReactNode;
  readonly value: ReactNode;
  readonly label: ReactNode;
  readonly tone?: "default" | "active" | "warn";
}) {
  return (
    <div className="flex items-center gap-3 rounded-xl border border-border/70 bg-card/60 px-4 py-3 shadow-xs/5 backdrop-blur-sm">
      <span
        aria-hidden
        className={cn(
          "flex size-9 shrink-0 items-center justify-center rounded-lg [&_svg]:size-4.5",
          tone === "active"
            ? "bg-primary/12 text-primary"
            : tone === "warn"
              ? "bg-destructive/12 text-destructive"
              : "bg-foreground/6 text-muted-foreground",
        )}
      >
        {icon}
      </span>
      <div className="flex min-w-0 flex-col">
        <span
          className={cn(
            "text-2xl font-semibold leading-none tabular-nums",
            tone === "warn" ? "text-destructive" : "text-foreground",
          )}
        >
          {value}
        </span>
        <span className="mt-1 truncate text-xs font-medium text-muted-foreground">{label}</span>
      </div>
    </div>
  );
}

function RunningNowCard() {
  const threads = useThreads();
  const navigate = useNavigate();
  const nowMs = Date.parse(`${useNowMinute()}:00Z`);
  const running = runningThreadsOf(threads);
  const open = (thread: (typeof running)[number]) =>
    void navigate({
      to: "/$environmentId/$threadId",
      params: buildThreadRouteParams(scopeThreadRef(thread.environmentId, thread.id)),
    });
  return (
    <Card icon={<ActivityIcon />} title={<T>Running now</T>} count={running.length}>
      {running.length === 0 ? (
        <EmptyLine icon={<CoffeeIcon />}>
          <T>Nothing is running</T>
        </EmptyLine>
      ) : (
        <ul className="flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto">
          {running.map((thread) => (
            <li key={`${thread.environmentId}:${thread.id}`}>
              <button
                type="button"
                onClick={() => open(thread)}
                className={cn(rowClassName, "py-2.5")}
              >
                <span aria-hidden className="relative ms-1 flex size-2.5 shrink-0">
                  <span className="absolute inline-flex size-full animate-ping rounded-full bg-primary/70" />
                  <span className="relative inline-flex size-2.5 rounded-full bg-primary" />
                </span>
                <span className="min-w-0 flex-1 truncate font-medium">{thread.title}</span>
                <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
                  {formatRelativeTimeLabel(thread.updatedAt, nowMs)}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function OpenPrsCard() {
  const threads = useThreads();
  const openPr = useOpenPrLink();
  const prs = openPrsOf(threads).slice(0, PR_LIMIT);
  return (
    <Card
      icon={<PullRequestGlyph.pullRequest />}
      title={<T>Open pull requests</T>}
      count={prs.length}
    >
      {prs.length === 0 ? (
        <EmptyLine icon={<CircleCheckIcon />}>
          <T>No open pull requests</T>
        </EmptyLine>
      ) : (
        <ul className="flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto">
          {prs.map((pr) => {
            const Glyph = pr.isDraft ? PullRequestGlyph.draft : PullRequestGlyph.pullRequest;
            return (
              <li key={pr.key}>
                <a
                  href={pr.url}
                  onClick={(event) => openPr(event, pr.url)}
                  className={rowClassName}
                >
                  <Glyph
                    aria-hidden
                    className={cn(
                      "size-4 shrink-0",
                      pr.isDraft ? "text-muted-foreground" : "text-primary",
                    )}
                  />
                  <span className="min-w-0 flex-1 truncate">{pr.title}</span>
                  <span className="flex shrink-0 items-center gap-1 rounded-md bg-muted px-1.5 py-0.5 text-xs text-muted-foreground">
                    <span className="max-w-32 truncate">{pr.repository.split("/").pop()}</span>
                    <span className="font-medium tabular-nums">#{pr.number}</span>
                  </span>
                </a>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}

function UsageCard() {
  const presentations = useAtomValue(environmentPresentations.presentationsWithProvidersAtom);
  const showUsed = useClientSettings((settings) => settings.usageLimitsShowUsed);
  const navigate = useNavigate();
  const now = Date.parse(`${useNowMinute()}:00Z`);
  const pools = collectLimitPools(collectLimitAccounts(presentations), now).filter(
    (pool) => displayLimitWindows(pool).length > 0,
  );
  return (
    <Card
      icon={<ChartNoAxesColumnIcon />}
      title={<T>Usage</T>}
      action={
        <Button size="xs" variant="ghost-muted" onClick={() => void navigate({ to: "/usage" })}>
          <T>Details</T>
          <ChevronRightIcon aria-hidden />
        </Button>
      }
    >
      {pools.length === 0 ? (
        <EmptyLine icon={<GaugeIcon />}>
          <T>No subscription limits reported</T>
        </EmptyLine>
      ) : (
        <ul className="flex min-h-0 flex-1 flex-col justify-center gap-3.5 overflow-y-auto px-2.5 py-1.5">
          {pools.map((pool) => {
            const remaining = poolTightestRemaining(pool);
            const label = providerClients.get(pool.driver)?.label ?? String(pool.driver);
            const color = barColor(pool.driver);
            const low = remaining <= LOW_REMAINING_PERCENT;
            return (
              <li key={pool.driver} className="flex flex-col gap-1.5">
                <div className="flex items-center gap-2">
                  <ProviderInstanceIcon
                    driverKind={pool.driver}
                    displayName={label}
                    indicatorBackground="var(--card)"
                    className="size-4 shrink-0"
                    iconClassName="size-4"
                  />
                  <span className="min-w-0 flex-1 truncate text-sm font-medium text-foreground">
                    {label}
                  </span>
                  <span
                    className={cn(
                      "shrink-0 text-sm font-semibold tabular-nums",
                      low ? "text-destructive" : "text-foreground",
                    )}
                  >
                    {usageLimitDisplayPercent(remaining, showUsed)}%
                  </span>
                </div>
                <span className="h-2 overflow-hidden rounded-full bg-foreground/10">
                  <span
                    className={cn("block h-full rounded-full", low && "bg-destructive")}
                    style={{
                      width: `${remaining}%`,
                      ...(low ? {} : { backgroundColor: color }),
                    }}
                  />
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}

function RecentThreadsCard() {
  const threads = useThreads();
  const navigate = useNavigate();
  const nowMs = Date.parse(`${useNowMinute()}:00Z`);
  const recent = [...threads]
    .filter((thread) => thread.archivedAt === null && thread.deletedAt === null)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .slice(0, RECENT_LIMIT);
  const open = (thread: (typeof recent)[number]) =>
    void navigate({
      to: "/$environmentId/$threadId",
      params: buildThreadRouteParams(scopeThreadRef(thread.environmentId, thread.id)),
    });
  return (
    <Card icon={<ClockIcon />} title={<T>Recent</T>}>
      {recent.length === 0 ? (
        <EmptyLine icon={<MessageSquareDashedIcon />}>
          <T>No threads yet</T>
        </EmptyLine>
      ) : (
        <ul className="flex min-h-0 flex-1 flex-col overflow-y-auto">
          {recent.map((thread) => (
            <li key={`${thread.environmentId}:${thread.id}`}>
              <button
                type="button"
                onClick={() => open(thread)}
                className={cn(rowClassName, "gap-2 py-1.5 text-xs")}
              >
                <span className="min-w-0 flex-1 truncate text-muted-foreground">
                  {thread.title}
                </span>
                <span className="shrink-0 text-xs text-muted-foreground/70 tabular-nums">
                  {formatRelativeTimeLabel(thread.updatedAt, nowMs)}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function HomeStats() {
  const gt = useGT();
  const threads = useThreads();
  const presentations = useAtomValue(environmentPresentations.presentationsWithProvidersAtom);
  const showUsed = useClientSettings((settings) => settings.usageLimitsShowUsed);
  const now = Date.parse(`${useNowMinute()}:00Z`);
  const runningCount = runningThreadsOf(threads).length;
  const prCount = openPrsOf(threads).length;
  const pools = collectLimitPools(collectLimitAccounts(presentations), now).filter(
    (pool) => displayLimitWindows(pool).length > 0,
  );
  const tightest = pools.length
    ? pools.reduce((lowest, pool) => Math.min(lowest, poolTightestRemaining(pool)), 100)
    : null;
  const usageLow = tightest !== null && tightest <= LOW_REMAINING_PERCENT;
  return (
    <div className="grid shrink-0 grid-cols-3 gap-4">
      <StatTile
        icon={<ActivityIcon />}
        value={runningCount}
        label={gt`Running now`}
        tone={runningCount > 0 ? "active" : "default"}
      />
      <StatTile
        icon={<PullRequestGlyph.pullRequest />}
        value={prCount}
        label={gt`Open pull requests`}
      />
      <StatTile
        icon={<GaugeIcon />}
        value={tightest === null ? "--" : `${usageLimitDisplayPercent(tightest, showUsed)}%`}
        label={showUsed ? gt`Highest usage` : gt`Lowest limit left`}
        tone={usageLow ? "warn" : "default"}
      />
    </div>
  );
}

export function HomePage() {
  const gt = useGT();
  const projects = useProjects();
  const contentArea = workspaceAreaProps("home", 1, gt({ context: "the home screen" })`Home`);
  if (projects.filter((project) => project.archivedAt == null).length === 0) {
    return <NoProjectsHero />;
  }
  return (
    <SidebarInset
      {...contentArea}
      role="main"
      className="flex h-dvh min-h-0 flex-col overflow-hidden overscroll-none"
    >
      {isElectron ? <WorkspacePageHeader electron /> : null}
      <div
        className="flex min-h-0 flex-1 flex-col gap-4 px-6 pt-4 pb-6"
        style={{ background: HOME_BACKGROUND }}
      >
        <div className="flex shrink-0 items-baseline justify-between">
          <h1 className="text-lg font-semibold tracking-tight text-foreground">
            <T>Home</T>
          </h1>
        </div>
        <HomeStats />
        <div className="grid min-h-0 flex-1 grid-cols-1 gap-4 lg:grid-cols-2">
          <RunningNowCard />
          <OpenPrsCard />
        </div>
        <div className="grid h-56 min-h-0 shrink-0 grid-cols-1 gap-4 lg:grid-cols-5">
          <div className="min-h-0 lg:col-span-3">
            <UsageCard />
          </div>
          <div className="min-h-0 lg:col-span-2">
            <RecentThreadsCard />
          </div>
        </div>
      </div>
    </SidebarInset>
  );
}
