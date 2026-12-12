import type { EnvironmentId, EnvironmentMachineKind } from "@t3tools/contracts";
import { useGT } from "gt-react";
import { MonitorIcon } from "lucide-react";

import { EnvironmentMachineIcon } from "../EnvironmentMachineIcon";
import {
  Menu,
  MenuCheckboxItem,
  MenuGroup,
  MenuGroupLabel,
  MenuPopup,
  MenuSeparator,
  MenuTrigger,
} from "../ui/menu";
import { SidebarHeaderIconButton } from "./SidebarThreadHeader";

export interface SidebarMachineScopeOption {
  readonly environmentId: EnvironmentId;
  readonly label: string;
  readonly threadCount: number;
}

export interface SidebarMachineScopeMenuProps {
  readonly machines: readonly SidebarMachineScopeOption[];
  /** Empty lists every machine. */
  readonly scopedEnvironmentIds: readonly string[];
  readonly environmentMachineById: ReadonlyMap<EnvironmentId, EnvironmentMachineKind>;
  readonly onSetScopedEnvironmentIds: (environmentIds: readonly string[]) => void;
}

/** Sidebar header filter that limits the thread list to the chosen machines. */
export function SidebarMachineScopeMenu({
  machines,
  scopedEnvironmentIds,
  environmentMachineById,
  onSetScopedEnvironmentIds,
}: SidebarMachineScopeMenuProps) {
  const gt = useGT();
  const scoped = machines.filter((machine) => scopedEnvironmentIds.includes(machine.environmentId));
  const isFiltered = scoped.length > 0;
  const firstScoped = scoped[0];

  const toggle = (environmentId: EnvironmentId) => {
    const next = scopedEnvironmentIds.includes(environmentId)
      ? scopedEnvironmentIds.filter((candidate) => candidate !== environmentId)
      : [...scopedEnvironmentIds, environmentId];
    // Every machine checked is the same list as no filter.
    onSetScopedEnvironmentIds(
      machines.every((machine) => next.includes(machine.environmentId)) ? [] : next,
    );
  };

  return (
    <Menu>
      <MenuTrigger
        render={
          <SidebarHeaderIconButton
            label={
              isFiltered
                ? gt`Machines: ${{ machines: scoped.map((machine) => machine.label).join(", ") }}`
                : gt`Machines`
            }
            data-sidebar-machine-scope={isFiltered ? "filtered" : "all"}
          />
        }
      >
        {firstScoped ? (
          <span className="relative flex shrink-0 text-primary">
            <EnvironmentMachineIcon
              aria-hidden
              kind={environmentMachineById.get(firstScoped.environmentId) ?? "server"}
              className="size-4"
            />
            {scoped.length > 1 ? (
              <span className="pointer-events-none absolute -right-1.5 -bottom-1.5 grid min-w-3 place-items-center rounded-full bg-primary px-0.5 text-4xs leading-3 font-semibold text-primary-foreground ring-2 ring-sidebar">
                {scoped.length}
              </span>
            ) : null}
          </span>
        ) : (
          <MonitorIcon className="size-4" />
        )}
      </MenuTrigger>
      <MenuPopup align="start" className="min-w-52">
        <MenuCheckboxItem
          checked={!isFiltered}
          closeOnClick
          onCheckedChange={() => onSetScopedEnvironmentIds([])}
        >
          {gt`All machines`}
        </MenuCheckboxItem>
        <MenuSeparator />
        <MenuGroup>
          <MenuGroupLabel>{gt`Show threads from`}</MenuGroupLabel>
          {machines.map((machine) => (
            <MenuCheckboxItem
              key={machine.environmentId}
              checked={scopedEnvironmentIds.includes(machine.environmentId)}
              onCheckedChange={() => toggle(machine.environmentId)}
            >
              <span className="flex min-w-0 items-center gap-2">
                <EnvironmentMachineIcon
                  aria-hidden
                  kind={environmentMachineById.get(machine.environmentId) ?? "server"}
                  className="size-3.5 shrink-0 text-muted-foreground"
                />
                <span className="min-w-0 flex-1 truncate">{machine.label}</span>
                <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
                  {machine.threadCount}
                </span>
              </span>
            </MenuCheckboxItem>
          ))}
        </MenuGroup>
      </MenuPopup>
    </Menu>
  );
}
