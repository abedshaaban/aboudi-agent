import { useAtomValue } from "@effect/atom-react";
import {
  scopedProjectKey,
  scopeProjectRef,
  scopeThreadRef,
} from "@t3tools/client-runtime/environment";
import { threadRuntimeIsActive } from "@t3tools/client-runtime/state/shell";
import { collectLimitAccounts } from "@t3tools/shared/usageLimits";
import { useNavigate } from "@tanstack/react-router";
import { T, useGT, useMessages } from "gt-react";
import {
  ActivityIcon,
  ChevronDownIcon,
  ChevronRightIcon,
  CircleCheckIcon,
  ClockIcon,
  CoffeeIcon,
  GaugeIcon,
  HouseIcon,
  MessageSquareDashedIcon,
  MessageSquareIcon,
  PlusIcon,
} from "lucide-react";
import { type ReactNode, useId, useState } from "react";

import { openCommandPalette } from "../../commandPaletteBus";
import { isElectron } from "../../env";
import { useNowMinute } from "../../hooks/useNowMinute";
import { useClientSettings } from "../../hooks/useSettings";
import { useOpenPrLink } from "../../lib/openPullRequestLink";
import { cn } from "../../lib/utils";
import { workspaceAreaProps } from "../../lib/workspaceFocus";
import { useProjects, useVisibleThreadShells } from "../../state/entities";
import { environmentPresentations } from "../../state/presentation";
import { buildThreadRouteParams } from "../../threadRoutes";
import { formatRelativeTimeLabel } from "../../timestampFormat";
import { NoProjectsHero } from "../NoProjectsHero";
import { PULL_REQUEST_STATE_PRESENTATION, PullRequestGlyph } from "../pullRequest/pullRequestIcons";
import { Button } from "../ui/button";
import { SidebarInset } from "../ui/sidebar";
import { WorkspacePageHeader } from "../WorkspacePageHeader";
import { UsageAccountCards } from "./UsageAccountCards";

const ACCOUNT_PREVIEW_COUNT = 2;
const RECENT_LIMIT = 6;
const PR_PREVIEW_COUNT = 8;
type Threads = ReturnType<typeof useVisibleThreadShells>;

const rowClassName =
  "group/row flex w-full cursor-pointer items-center gap-3 rounded-lg px-3 py-3 text-start text-sm outline-none transition-colors hover:bg-foreground/5 focus-visible:bg-foreground/5 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset";

function isRunning(thread: Threads[number]) {
  return threadRuntimeIsActive(thread.runtime) || thread.remoteWorking === true;
}

function openPrsOf(threads: Threads) {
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

function Panel({
  icon,
  title,
  count,
  action,
  children,
}: {
  readonly icon: ReactNode;
  readonly title: ReactNode;
  readonly count?: number | undefined;
  readonly action?: ReactNode;
  readonly children: ReactNode;
}) {
  const headingId = useId();
  return (
    <section
      aria-labelledby={headingId}
      className="min-w-0 rounded-2xl border border-border/65 bg-card text-card-foreground shadow-xs/5"
    >
      <div className="flex min-h-13 items-center gap-2.5 border-b border-border/55 px-4 @md/home:px-5">
        <span aria-hidden className="shrink-0 text-muted-foreground [&_svg]:size-4.5">
          {icon}
        </span>
        <h2 id={headingId} className="text-base font-semibold tracking-tight">
          {title}
        </h2>
        {count !== undefined ? (
          <span className="min-w-5 rounded-md bg-foreground/7 px-1.5 py-0.5 text-center text-xs font-medium text-foreground/75 tabular-nums">
            {count}
          </span>
        ) : null}
        {action ? <div className="ms-auto">{action}</div> : null}
      </div>
      {children}
    </section>
  );
}

function EmptyLine({ icon, children }: { readonly icon: ReactNode; readonly children: ReactNode }) {
  return (
    <div className="flex items-center justify-center gap-2 px-4 py-7 text-sm text-muted-foreground">
      <span aria-hidden className="[&_svg]:size-4">
        {icon}
      </span>
      {children}
    </div>
  );
}

function ThreadList({
  threads,
  projectNames,
  now,
  running = false,
}: {
  readonly threads: Threads;
  readonly projectNames: ReadonlyMap<string, string>;
  readonly now: number;
  readonly running?: boolean;
}) {
  const navigate = useNavigate();
  const m = useMessages();
  if (threads.length === 0) {
    return running ? (
      <EmptyLine icon={<CoffeeIcon />}>
        <T>Nothing is running</T>
      </EmptyLine>
    ) : (
      <EmptyLine icon={<MessageSquareDashedIcon />}>
        <T>No recent threads</T>
      </EmptyLine>
    );
  }
  return (
    <ul className="divide-y divide-border/35 p-1 @md/home:p-2">
      {threads.map((thread) => {
        const project = projectNames.get(scopedProjectKey(thread));
        return (
          <li key={`${thread.environmentId}:${thread.id}`}>
            <button
              type="button"
              onClick={() =>
                void navigate({
                  to: "/$environmentId/$threadId",
                  params: buildThreadRouteParams(scopeThreadRef(thread.environmentId, thread.id)),
                })
              }
              className={rowClassName}
            >
              <span aria-hidden className="flex size-5 shrink-0 items-center justify-center">
                {running ? (
                  <span className="size-2 rounded-full bg-success ring-4 ring-success/12" />
                ) : (
                  <MessageSquareIcon className="size-4 text-muted-foreground" />
                )}
              </span>
              <span className="min-w-0 flex-1">
                <span className="line-clamp-2 font-medium wrap-anywhere">{thread.title}</span>
                {project ? (
                  <span className="mt-0.5 block truncate text-xs text-muted-foreground">
                    {project}
                  </span>
                ) : null}
              </span>
              <time
                dateTime={thread.updatedAt}
                className="shrink-0 text-xs text-muted-foreground tabular-nums"
              >
                {formatRelativeTimeLabel(thread.updatedAt, now, m)}
              </time>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

function ExpandButton({
  expanded,
  onToggle,
}: {
  readonly expanded: boolean;
  readonly onToggle: () => void;
}) {
  return (
    <div className="flex justify-center border-t border-border/55 py-2">
      <Button size="compact" variant="ghost" aria-expanded={expanded} onClick={onToggle}>
        {expanded ? <T>Show less</T> : <T>Show more</T>}
        <ChevronDownIcon aria-hidden className={cn(expanded && "rotate-180")} />
      </Button>
    </div>
  );
}

function OpenPrsPanel({ threads }: { readonly threads: Threads }) {
  const openPr = useOpenPrLink();
  const m = useMessages();
  const [expanded, setExpanded] = useState(false);
  const prs = openPrsOf(threads);
  const visible = expanded ? prs : prs.slice(0, PR_PREVIEW_COUNT);
  return (
    <Panel
      icon={<PullRequestGlyph.pullRequest />}
      title={<T>Open pull requests</T>}
      count={prs.length}
    >
      {prs.length === 0 ? (
        <EmptyLine icon={<CircleCheckIcon />}>
          <T>No open pull requests</T>
        </EmptyLine>
      ) : (
        <ul className="divide-y divide-border/35 p-1 @md/home:p-2">
          {visible.map((pr) => {
            const { Icon, label, toneClassName } =
              PULL_REQUEST_STATE_PRESENTATION[pr.isDraft ? "draft" : "open"];
            return (
              <li key={pr.key}>
                <a
                  href={pr.url}
                  onClick={(event) => openPr(event, pr.url)}
                  className={rowClassName}
                >
                  <Icon aria-hidden className={cn("size-4.5 shrink-0", toneClassName)} />
                  <span className="min-w-0 flex-1">
                    <span className="line-clamp-2 font-medium wrap-anywhere">{pr.title}</span>
                    <span className="mt-0.5 flex items-center gap-1.5 text-xs text-muted-foreground">
                      <span className="truncate">{pr.repository}</span>
                      <span className="shrink-0 tabular-nums">#{pr.number}</span>
                      {pr.isDraft ? (
                        <span className="shrink-0 rounded bg-foreground/7 px-1.5">{m(label)}</span>
                      ) : null}
                    </span>
                  </span>
                  <ChevronRightIcon
                    aria-hidden
                    className="size-4 shrink-0 text-muted-foreground opacity-0 group-hover/row:opacity-100 group-focus-visible/row:opacity-100"
                  />
                </a>
              </li>
            );
          })}
        </ul>
      )}
      {prs.length > PR_PREVIEW_COUNT ? (
        <ExpandButton expanded={expanded} onToggle={() => setExpanded(!expanded)} />
      ) : null}
    </Panel>
  );
}

function UsagePanel({ now }: { readonly now: number }) {
  const presentations = useAtomValue(environmentPresentations.presentationsWithProvidersAtom);
  const showUsed = useClientSettings((settings) => settings.usageLimitsShowUsed);
  const navigate = useNavigate();
  const [expanded, setExpanded] = useState(false);
  const accounts = collectLimitAccounts(presentations);
  const visible = expanded ? accounts : accounts.slice(0, ACCOUNT_PREVIEW_COUNT);
  return (
    <Panel
      icon={<GaugeIcon />}
      title={<T>Usage</T>}
      count={accounts.length > 1 ? accounts.length : undefined}
      action={
        <Button size="compact" variant="ghost" onClick={() => void navigate({ to: "/usage" })}>
          <T>Details</T>
          <ChevronRightIcon aria-hidden />
        </Button>
      }
    >
      {accounts.length === 0 ? (
        <EmptyLine icon={<GaugeIcon />}>
          <T>No subscription limits reported</T>
        </EmptyLine>
      ) : (
        <UsageAccountCards accounts={visible} now={now} showUsed={showUsed} />
      )}
      {accounts.length > ACCOUNT_PREVIEW_COUNT ? (
        <ExpandButton expanded={expanded} onToggle={() => setExpanded(!expanded)} />
      ) : null}
    </Panel>
  );
}

function ActivityPanels({
  now,
  projects,
}: {
  readonly now: number;
  readonly projects: ReturnType<typeof useProjects>;
}) {
  const threads = useVisibleThreadShells().filter(
    (thread) => thread.archivedAt === null && thread.deletedAt === null,
  );
  const projectNames = new Map(
    projects.map((project) => [
      scopedProjectKey(scopeProjectRef(project.environmentId, project.id)),
      project.title,
    ]),
  );
  const running = threads.filter(isRunning);
  const recent = threads
    .filter((thread) => !isRunning(thread))
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .slice(0, RECENT_LIMIT);
  return (
    <div className="grid items-start gap-4 @[52rem]/home:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] @[52rem]/home:gap-5">
      <div className="grid min-w-0 gap-4 @[52rem]/home:gap-5">
        <Panel
          icon={<ActivityIcon className={cn(running.length > 0 && "text-success-foreground")} />}
          title={<T>Running now</T>}
          count={running.length}
        >
          <ThreadList threads={running} projectNames={projectNames} now={now} running />
        </Panel>
        <Panel icon={<ClockIcon />} title={<T>Recent threads</T>}>
          <ThreadList threads={recent} projectNames={projectNames} now={now} />
        </Panel>
      </div>
      <OpenPrsPanel threads={threads} />
    </div>
  );
}

export function HomePage() {
  const gt = useGT();
  const projects = useProjects();
  const contentArea = workspaceAreaProps("home", 1, gt({ context: "the home screen" })`Home`);
  const now = Date.parse(`${useNowMinute()}:00Z`);
  const today = new Date(now).toLocaleDateString(undefined, {
    weekday: "long",
    month: "short",
    day: "numeric",
  });
  if (!projects.some((project) => project.archivedAt == null)) return <NoProjectsHero />;
  return (
    <SidebarInset
      {...contentArea}
      role="main"
      className="@container/home h-dvh min-h-0 overflow-hidden"
    >
      <WorkspacePageHeader electron={isElectron} className="border-b border-border/50">
        <HouseIcon aria-hidden className="size-4 shrink-0 text-primary" />
        <h1 className="truncate text-sm font-semibold tracking-tight">
          <T>Home</T>
        </h1>
        <span className="hidden border-s border-border ps-3 text-xs text-muted-foreground @md/home:block">
          {today}
        </span>
        <div className="ms-auto [-webkit-app-region:no-drag]">
          <Button size="compact" onClick={() => openCommandPalette({ open: "new-thread-in" })}>
            <PlusIcon aria-hidden />
            <T>New thread</T>
          </Button>
        </div>
      </WorkspacePageHeader>
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain scrollbar-gutter-both">
        <div className="mx-auto grid max-w-[86rem] gap-4 p-3 @md/home:p-5 @[52rem]/home:gap-5 @[52rem]/home:p-6">
          <UsagePanel now={now} />
          <ActivityPanels now={now} projects={projects} />
        </div>
      </div>
    </SidebarInset>
  );
}
